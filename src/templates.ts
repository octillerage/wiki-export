// Only fixed markup lives here. Labels and URLs are assigned after cloning.
export const readerTemplates = `<template id="wiki-parts">
<a></a><article></article><aside></aside><button type="button"></button>
<details><summary></summary></details><dialog></dialog><div></div><h2></h2>
<img><input><mark></mark><p></p><small></small><span></span><strong></strong>
<ul><li></li></ul>
<svg xmlns="http://www.w3.org/2000/svg"><line/><path/><g/><title></title><circle/><text/></svg>
</template>`;

type HtmlTag='a'|'article'|'aside'|'button'|'details'|'summary'|'dialog'|'div'|'h2'|'img'|'input'|'mark'|'p'|'small'|'span'|'strong'|'ul'|'li';
type Parts=Pick<HTMLElementTagNameMap,HtmlTag> & Pick<SVGElementTagNameMap,'svg'|'path'|'line'|'g'|'title'|'circle'|'text'>;
export type ControlTag=HtmlTag;
export type Part=<K extends keyof Parts>(tag:K)=>Parts[K];

// Serialized into each standalone script. Import shallowly so containers start empty.
function parts():Part {
	const template=document.querySelector<HTMLTemplateElement>('template#wiki-parts');
	if (!template) throw new Error('Missing wiki templates');
	const nodes=new Map(Array.from(template.content.querySelectorAll('*'),el=>[el.localName,el]));
	return <K extends keyof Parts>(tag:K)=>{
		const node=nodes.get(tag);
		if(!node) throw new Error('Unknown wiki component: '+tag);
		return document.importNode(node,false) as Parts[K];
	};
}

export function templateScript() {
	return 'const wikiPart=('+parts.toString()+')();\n';
}
