import { checkSavedZip } from './saved-zip.ts';
import { Modal, type App } from 'obsidian';
import type { PackingUpdate } from './progress.ts';

function duration(seconds:number) {
	const n=Math.max(0,Math.round(seconds));
	return (n>=3600?Math.floor(n/3600)+'h ':'')+(n>=60?Math.floor(n/60)%60+'m ':'')+n%60+'s';
}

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
	private readonly time = this.metric('Packing time left');
	private readonly actions = this.contentEl.createDiv({cls:'modal-button-container'});
	private readonly cancel = this.actions.createEl('button',{text:'Cancel export'});
	private total = 0;
	private readonly started=performance.now();
	private readonly elapsedTime=this.metric('Elapsed');
	private timer?:number;
	private currentFile='';
	private fileStart=0;
	private firstBytes=0;
	private pdfStart=0;
	private pdfFile='';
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
		this.setTitle('Step 1 of 2 · pack the wiki');
		this.elapsedTime.setText(duration(0));
		this.timer=window.setInterval(()=>this.elapsedTime.setText(duration((performance.now()-this.started)/1000)),1000);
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
		window.clearInterval(this.timer);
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
		this.finish(result.blob?'Step 2 of 2 · Save the ZIP':'Export complete');
		this.percent.setText(result.blob?'':'100%');
		this.bar.value=100;
		if(result.blob) this.bar.remove();
		this.task.setText(result.blob?'Packing complete · Download requested':'Wiki saved');
		this.detail.addClass('we-result');
		this.detail.setText((result.mode??'ZIP')+' · '+result.target);
		this.stats.empty();
		this.metric('Packing time').setText(duration((performance.now()-this.started)/1000));
		this.metric('Notes exported').setText(result.count.toLocaleString());
		this.metric('ZIP size').setText(bytes===undefined?'Unavailable':formatSize(bytes));
		this.metric('Unresolved links').setText(result.warnings.length.toLocaleString());
		const info=this.contentEl.createDiv({cls:'we-info'});
		this.actions.before(info);
		if(result.blob) {
			const notice=info.createDiv({cls:'we-download-status'});
			const original=result.blob;
			notice.setAttribute('role','status');
			const title=notice.createEl('strong');
			const status=notice.createDiv();
			const reset=()=>{
				notice.removeClass('we-verified');
				title.setText('Wait before extracting');
				status.setText('The file may still be growing. Keep this window open and check the saved file before extracting.');
			};
			reset();
			notice.createDiv({text:'Expected size · '+original.size.toLocaleString()+' bytes'});
			const input=this.actions.createEl('input',{type:'file',attr:{accept:'.zip',hidden:''}});
			const check=this.actions.createEl('button',{text:'Check saved zip',cls:'mod-cta'});
			check.onclick=()=>{input.value='';input.click();};
			input.onchange=()=>{
				const file=input.files?.[0];
				if(!file) return;
				reset();
				check.disabled=true;
				title.setText('Checking saved zip…');
				status.setText(file.name);
				void checkSavedZip(file,original).catch(()=>'Cannot read the file yet. Wait for Windows to finish saving and try again.').then(issue=>{
					check.disabled=false;
					if(!issue) notice.addClass('we-verified');
					title.setText(issue?'Download unconfirmed':'Ready to extract');
					status.setText(issue||file.name+' · Size and ZIP ending match.');
				});
			};
			this.resetDownload=reset;
		}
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
		info.createDiv({text:result.blob?'Only use Download again if the first download did not start.':'Saved in the folder you chose in the Save dialog. The full path is unavailable.'});
		info.createDiv({text:'Extract the ZIP, then open Open Wiki.html.'});
		if(result.blob) {
			const url=URL.createObjectURL(result.blob);
			info.createEl('p',{text:'Save the file outside your vault.'});
			const link=this.actions.createEl('a',{attr:{href:url,download:result.target,hidden:''}});
			const retry=this.actions.createEl('button',{text:'Download again'});
			retry.onclick=()=>{this.resetDownload?.();link.click();};
			this.download=url;
			this.cleanup=result.cleanup;
			link.click();
		}
	}
	private resetDownload?:()=>void;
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
		if(data.preview&&(data.file!==this.pdfFile||data.preview.page===1)) {
			this.pdfFile=data.file;
			this.pdfStart=now;
		}
		if(data.current&&this.currentFile!==data.file) {
			this.currentFile=data.file;
			this.fileStart=now;
			this.firstBytes=data.current.done;
		}
		if (now-this.last<100 && data.phase==='packing' && data.completed<this.total && this.last) return;
		this.last=now;
		const pct=Math.floor(data.fraction*100);
		this.bar.value=pct;
		this.percent.setText(pct+'%');
		this.files.setText(data.completed.toLocaleString()+' / '+this.total.toLocaleString());
		const elapsed=(now-this.started)/1000;
		let fileLeft=0;
		if(data.current&&data.current.done>this.firstBytes) {
			fileLeft=(now-this.fileStart)/1000*(data.current.total-data.current.done)/(data.current.done-this.firstBytes);
		}
		if(data.preview?.count&&data.preview.page>1) fileLeft=(now-this.pdfStart)/1000*(data.preview.count-data.preview.page)/(data.preview.page-1);
		if(data.fraction>0&&elapsed>=1) {
			const left=Math.max(fileLeft,elapsed*(1-data.fraction)/data.fraction);
			this.time.setText('≈ '+duration(left));
		}
		if(data.preview) {
			const {page,count}=data.preview;
			this.task.setText('PDF preview · Page '+page+(count?' of '+count:''));
			this.detail.setText((fileLeft>0?'This PDF ≈ '+duration(fileLeft)+' left · ':'')+data.file);
			this.size.setText('≈ '+formatSize(data.size));
			return;
		}
		this.task.setText({packing:'Packing wiki',checking:'Checking archive',saving:'Finalizing ZIP'}[data.phase]);
		this.detail.setText(data.current ? (fileLeft>0?'This file ≈ '+duration(fileLeft)+' left · ':'')+formatSize(data.current.done)+' / '+formatSize(data.current.total)+' · '+data.file : data.file || (data.phase==='checking'?'Verifying ZIP contents':'Writing the ZIP directory and closing the archive…'));
		this.size.setText((data.phase==='packing'?'≈ ':'')+formatSize(data.size));
		if (data.phase==='saving') this.time.setText('Finishing…');
	}
}
