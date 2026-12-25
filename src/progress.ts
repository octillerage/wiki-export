export interface PackingUpdate {
	phase: 'packing' | 'checking' | 'saving';
	completed: number;
	bytes: number;
	fraction: number;
	size: number;
	file: string;
	preview?: {page:number; count?:number};
	current?: {done:number; total:number};
}

// Include a per-page allowance for navigation and the extra offline download payload.
export function packingMeter(weights: Map<string, number>, report: (update: PackingUpdate) => void) {
	const total = weights.size;
	let remaining = [...weights.values()].reduce((a,b)=>a+b,0);
	const planned = Math.max(1,remaining);
	let bytes = 0;
	let fraction = 0;
	function emit(phase: PackingUpdate['phase'], file: string, value: number) {
		fraction = Math.max(fraction,value);
		report({phase, file, fraction, bytes, size:bytes+remaining, completed:total-weights.size});
	}
	return {
		start(file: string) { emit('packing',file,0); },
		preview(file:string,page:number,count:number|undefined,written:number) {
			bytes=written;
			report({phase:'packing',file,fraction,bytes,size:bytes+remaining,completed:total-weights.size,preview:{page,count}});
		},
		partial(path:string,written:number,done:number,length:number) {
			const weight=weights.get(path);
			if(!weight||length<=0) return;
			const part=Math.min(1,done/length);
			const left=remaining-weight*part;
			bytes=written;
			const value=.9*(.65*(1-left/planned)+.35*(1-(weights.size-part)/total));
			fraction=Math.max(fraction,value);
			report({phase:'packing',file:path,fraction,bytes,size:bytes+left,completed:total-weights.size,current:{done,total:length}});
		},
		entry(path: string, written: number, finished = false) {
			bytes = written;
			if (finished) {
				remaining -= weights.get(path) ?? 0;
				weights.delete(path);
			}
			const byWeight = 1-remaining/planned;
			const byCount = 1-weights.size/Math.max(1,total);
			emit('packing',path,.9*(.65*byWeight+.35*byCount));
		},
		check(written: number, checked: number) {
			bytes=written;
			remaining=0;
			emit('checking','',.9+.08*Math.min(1,checked/Math.max(1,written)));
		},
		save() { emit('saving','',.99); }
	};
}
export type PackingMeter = ReturnType<typeof packingMeter>;
