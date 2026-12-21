export function samplePalette(doc: Document) {
	const result: Record<string,string> = { Mode: doc.body.classList.contains('theme-dark') ? 'Dark' : 'Light' };
	const body = getComputedStyle(doc.body);
	const probe = doc.createElement('span');
	probe.hidden = true;
	doc.body.appendChild(probe);
	const ctx = doc.createElement('canvas').getContext('2d');
	const names: Record<string,string> = {
		'Page':'background-primary','Sidebar':'background-secondary','Paper':'rtm-bg-paper',
		'Text':'text-normal','Muted':'text-muted','Accent':'text-accent','Link':'link-color',
		'Selection':'text-selection','Border':'background-modifier-border','Highlight':'text-highlight-bg',
		'Graph node':'graph-node','Graph line':'graph-line','Graph active':'graph-node-focused',
		'Graph tag':'graph-node-tag','Code':'code-normal','Code background':'code-background'
	};
	for (let i=1;i<=6;i++) names['Heading '+i]='h'+i+'-color';
	for (let i=1;i<=15;i++) names['Folder '+i]='rtm-folder-color-'+i;
	for (const hue of ['red','orange','yellow','green','cyan','blue','purple','pink']) names[hue]='color-'+hue;
	try {
		if (!ctx) return result;
		for (const [key,name] of Object.entries(names)) {
			const value = body.getPropertyValue('--'+name).trim();
			if (!value || !CSS.supports('color',value)) continue;
			probe.style.color = value;
			ctx.clearRect(0,0,1,1);
			ctx.fillStyle = getComputedStyle(probe).color;
			ctx.fillRect(0,0,1,1);
			const bytes = ctx.getImageData(0,0,1,1).data;
			result[key] = '#'+Array.from(bytes.slice(0,bytes[3]===255?3:4),n=>n.toString(16).padStart(2,'0')).join('');
		}
	} finally { probe.remove(); }
	return result;
}
