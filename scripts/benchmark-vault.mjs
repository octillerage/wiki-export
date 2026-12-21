import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) throw Error('Choose a new disposable fixture path');
await mkdir(root);
function title(n) { return 'Note ' + String(n % 5000).padStart(4, '0'); }
for (let group = 0; group < 100; group++) {
	const folder = join(root, 'Folder ' + String(group).padStart(2, '0'));
	await mkdir(folder);
	for (let n = group * 50; n < group * 50 + 50; n++) {
		const header = '# ' + title(n) + '\n\n[[' + title(n + 1) + ']] and [[' + title(n + 77) + ']]\n\n';
		const body = 'Measured flux in zephyr turbine ' + n + ' at calibration point ' + group + '. **Design** and analysis.\n\n';
		const data = (header + body.repeat(40)).slice(0, 2048);
		await writeFile(join(folder, title(n) + '.md'), data, {flag: 'wx'});
	}
}
