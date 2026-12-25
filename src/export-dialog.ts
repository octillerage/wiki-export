import { Modal, type App } from 'obsidian';
import type { PackingUpdate } from './progress.ts';

function formatSize(bytes:number) {
	const unit = Math.min(4,Math.floor(Math.log(Math.max(1,bytes))/Math.log(1024)));
	return (bytes/1024**unit).toFixed(unit ? 1 : 0)+' '+['B','KB','MB','GB','TB'][unit]!;
}

export class ExportDialog extends Modal {
	private readonly phase = this.contentEl.createDiv({cls:'we-phase',attr:{role:'status'}});
	private readonly percent = this.phase.createSpan();
	private readonly task = this.phase.createSpan();
	private readonly bar = this.contentEl.createEl('progress',{attr:{max:'100','aria-label':'Export progress'}});
	private readonly detail = this.contentEl.createDiv({cls:'we-detail'});
	private readonly stats = this.contentEl.createDiv({cls:'we-stats'});
	private readonly files = this.metric('Files packed');
	private readonly size = this.metric('Estimated ZIP');
	private readonly time = this.metric('Time left');
	private readonly actions = this.contentEl.createDiv({cls:'modal-button-container'});
	private readonly cancel = this.actions.createEl('button',{text:'Cancel export'});
	private total = 0;
	private started = 0;
	private last = 0;
	private done = false;
	private readonly closeButton:HTMLElement|null;
	private onlineNotice?: HTMLElement;
	showOnlineWarning(count:number) {
		const note=this.contentEl.createEl("p",{attr:{role:"status"}});
		note.setText("Continuing offline. Skipping "+count+" online media source"+(count===1?"":"s")+". See About this wiki for affected notes.");
		this.actions.before(note);
		this.onlineNotice=note;
	}
	private largeNotice?: HTMLElement;

	constructor(app:App, private control:AbortController) {
		super(app);
		this.setTitle('Export wiki');
		this.modalEl.addClass('wiki-export-progress');
		this.task.setText('Reading notes…');
		this.cancel.onclick=()=>this.stop();
		this.scope.register([], 'Escape',()=>false);
		// Obsidian 1.16 uses a header button. Older releases use modal-close-button.
		const closeButton=this.modalEl.querySelector<HTMLElement>(
			':scope > .modal-header-button:not(.mod-start):not(.mod-cta), :scope > .modal-close-button'
		);
		closeButton?.setAttribute('aria-label','Cancel export');
		closeButton?.addEventListener('click',event=>{
			event.stopImmediatePropagation();
			if (this.done) this.dismiss();
			else this.stop();
		},true);
		this.closeButton=closeButton;
	}

	private metric(label:string) {
		const box=this.stats.createDiv();
		box.createDiv({text:label});
		return box.createEl('strong',{text:'Calculating…'});
	}

	private stop() {
		if (this.done || this.control.signal.aborted) return;
		this.cancel.disabled=true;
		this.task.setText('Cancelling…');
		this.detail.setText('Cleaning up temporary files');
		this.control.abort();
	}

	// Obsidian requests close on backdrop clicks. Only explicit controls dismiss results.
	override close() {
		this.modalEl.focus({preventScroll:true});
	}

	private dismiss() {
		if (this.done) {
			const download=this.download;
			const cleanup=this.cleanup;
			if(download) window.setTimeout(()=>{URL.revokeObjectURL(download);void cleanup?.();},60000);
			this.download=undefined;
			super.close();
		}
	}

	private finish(title:string) {
		this.done=true;
		this.closeButton?.setAttribute('aria-label','Close');
		this.onlineNotice?.remove();
		this.largeNotice?.remove();
		this.setTitle(title);
		this.actions.empty();
		const close=this.actions.createEl('button',{text:'Close'});
		close.onclick=()=>this.dismiss();
		close.focus();
	}

	complete(result:{target:string;mode?:string;cleanup?:()=>Promise<void>;blob?:Blob;skipped?:number;count:number;drawingWarnings?:string[];warnings:{sourcePath:string;link:string}[]},bytes?:number) {
		this.finish(result.blob?'ZIP ready':'Export complete');
		this.percent.setText('100%');
		this.bar.value=100;
		this.task.setText(result.blob?'Download requested':'Wiki saved');
		this.detail.addClass('we-result');
		this.detail.setText((result.mode??'ZIP')+' · '+result.target);
		this.stats.empty();
		this.metric('Notes exported').setText(result.count.toLocaleString());
		this.metric('ZIP size').setText(bytes===undefined?'Unavailable':formatSize(bytes));
		this.metric('Unresolved links').setText(result.warnings.length.toLocaleString());
		const info=this.contentEl.createDiv({cls:'we-info'});
		this.actions.before(info);
		if (result.skipped) info.createEl('p',{text:result.skipped+' online media source'+(result.skipped===1?'':'s')+' skipped. See About this wiki for details.'});
		if (result.drawingWarnings?.length) {
			const report=info.createEl('details');
			report.createEl('summary',{text:'Review file previews ('+result.drawingWarnings.length+')'});
			const list=report.createEl('ul');
			for (const text of result.drawingWarnings) list.createEl('li',{text});
		}
		if (result.warnings.length) {
			const details=info.createEl('details');
			details.createEl('summary',{text:'Review unresolved links'});
			const list=details.createEl('ul');
			for (const warning of result.warnings.slice(0,100)) {
				list.createEl('li',{text:warning.sourcePath+' → '+warning.link});
			}
			if (result.warnings.length>100) details.createDiv({text:'Showing the first 100 links.'});
		}
		info.createDiv({text:result.blob?'Check Downloads or the folder you chose. If the download did not start, use Download again.':'Saved in the folder you chose in the Save dialog. The full path is unavailable.'});
		info.createDiv({text:'Extract the ZIP, then open Open Wiki.html.'});
		if(result.blob) {
			const url=URL.createObjectURL(result.blob);
			info.createEl('p',{text:'Save the ZIP outside your vault.'});
			const retry=this.actions.createEl('a',{text:'Download again',cls:'mod-cta',attr:{href:url,download:result.target}});
			this.download=url;
			this.cleanup=result.cleanup;
			retry.click();
		}
	}
	private download?:string;
	private cleanup?:()=>Promise<void>;

	failed(error:unknown) {
		const cancelled=this.control.signal.aborted;
		this.finish(cancelled?'Export cancelled':'Export failed');
		this.phase.remove();
		this.bar.remove();
		this.stats.remove();
		this.detail.addClass('we-result');
		this.detail.setText(cancelled?'No new ZIP was saved.':String(error));
	}

	reading(file:string) {
		this.detail.setText(file);
	}

	async selectLargeFile(path:string,size:number,mtime:number,signal:AbortSignal) {
		this.task.setText('Select the large attachment to stream');
		this.detail.setText(path+' · '+formatSize(size));
		const prompt=this.contentEl.createDiv({cls:'we-info',text:'Choose this original vault file so it can be packed in small pieces. Check its folder and filename before selecting.'});
		this.actions.before(prompt);
		const input=prompt.createEl('input',{type:'file'});
		const feedback=prompt.createDiv({attr:{role:'status'}});
		try {
			return await new Promise<File>((resolve,reject)=>{
				const cancel=()=>reject(new DOMException('Cancelled','AbortError'));
				if(signal.aborted) return cancel();
				signal.addEventListener('abort',cancel,{once:true});
				input.onchange=()=>{
					const file=input.files?.[0];
					if(!file||file.name!==path.split('/').pop()||file.size!==size||Math.abs(file.lastModified-mtime)>2000) {
						feedback.setText('That file does not match the vault entry. Please choose the original.');
						input.value='';
						return;
					}
					signal.removeEventListener('abort',cancel);
					resolve(file);
				};
			});
		} finally {prompt.remove();}
	}

	showLargeExport(total:number) {
		const info=this.contentEl.createDiv({cls:'we-info',text:'Large export · '+formatSize(total)+' of source files. Packing may take longer.'});
		this.actions.before(info);
		this.largeNotice=info;
	}

	prepare(notes:number, attachments:number, estimate:number) {
		this.total=notes+attachments;
		this.files.setText('0 / '+this.total.toLocaleString());
		this.task.setText('Preparing wiki…');
		this.detail.setText(notes.toLocaleString()+' notes · '+attachments.toLocaleString()+' attachments');
		this.size.setText('≈ '+formatSize(estimate));
	}

	update(data:PackingUpdate) {
		if (this.control.signal.aborted) return;
		const now=performance.now();
		if (!this.started) this.started=now;
		if (now-this.last<100 && data.phase==='packing' && data.completed<this.total && this.last) return;
		this.last=now;
		const pct=Math.floor(data.fraction*100);
		this.bar.value=pct;
		this.percent.setText(pct+'%');
		this.files.setText(data.completed.toLocaleString()+' / '+this.total.toLocaleString());
		this.task.setText({packing:'Packing wiki',checking:'Checking archive',saving:'Saving wiki'}[data.phase]);
		this.detail.setText(data.file || (data.phase==='checking'?'Verifying ZIP contents':'Checking destination'));
		this.size.setText((data.phase==='packing'?'≈ ':'')+formatSize(data.size));
		const elapsed=(now-this.started)/1000;
		if (data.phase==='saving') this.time.setText('Finishing…');
		else if (elapsed>=1 && data.fraction>0) {
			const left=Math.ceil(elapsed*(1-data.fraction)/data.fraction);
			this.time.setText(left<5?'Under 5s':left<60?'≈ '+left+'s':'≈ '+Math.floor(left/60)+'m '+left%60+'s');
		}
	}
}
