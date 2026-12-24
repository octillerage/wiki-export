import { escapeHtml } from './markdown.ts';

function size(n:number) {
	const units=['B','KiB','MiB','GiB','TiB'];
	const i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)));
	return (n/1024**i).toFixed(i ? 2 : 0)+' '+units[i]!;
}

export class StorageReport {
	total=0;
	private groups=new Map<string,number>();
	private rows=new Map<string,{original:number;extra:number}>();

	record(entry:string,source:string, bytes:number, extra:boolean) {
		const category=entry.startsWith('downloads/')?'Offline download copies':entry.startsWith('assets/')?'Attachments':entry.startsWith('pdf/')?'PDF previews':entry.startsWith('file-pages/')?'File pages':entry.startsWith('pages/')?'Note pages':/^(sources|drawings)\//.test(entry)?'Drawings':'Reader and index';
		this.groups.set(category,(this.groups.get(category)??0)+bytes);
		this.total+=bytes;
		if (!source) return;
		const row=this.rows.get(source)??{original:0,extra:0};
		if (extra) row.extra+=bytes;
		else row.original+=bytes;
		this.rows.set(source,row);
	}

	page(html:string) {
		const rows=[...this.rows].sort(([,a],[,b])=>b.original+b.extra-a.original-a.extra).slice(0,10);
		const items=rows.map(([name,row])=>'<tr><td>'+escapeHtml(name)+'</td><td>'+size(row.original)+'</td><td>'+size(row.extra)+'</td><td><strong>'+size(row.extra+row.original)+'</strong></td></tr>').join('');
		let result=html;
		for (let i=0;i<6;i++) {
			const bytes=this.total+new TextEncoder().encode(result).length;
			const groups=new Map(this.groups);
			groups.set('Reader and index',(groups.get('Reader and index')??0)+new TextEncoder().encode(result).length);
			const breakdown=[...groups].sort((a,b)=>b[1]-a[1]).map(([label,n])=>'<li>'+label+' · '+size(n)+'</li>').join('');
			const report='<section class="wiki-storage"><h2>Wiki storage</h2><p><strong>'+size(bytes)+' extracted</strong> ('+bytes.toLocaleString('en-US')+' bytes). The compressed ZIP size can differ.</p><ul>'+breakdown+'</ul>'+
				(items?'<h3>Largest files</h3><p>Ranked by extracted size. Extras include offline download copies, drawing sources and previews. Shared search and navigation files count toward the total only.</p><div><table><thead><tr><th>File</th><th>File size</th><th>Extras</th><th>Total</th></tr></thead><tbody>'+items+'</tbody></table></div></section>':'</section>');
			result=html.replace('<!--wiki-storage-->',()=>'<details class="wa-panel"><summary>Storage and largest files · '+size(bytes)+' extracted</summary>'+report+'</details>');
			if (this.total+new TextEncoder().encode(result).length===bytes) break;
		}
		return result;
	}
}
