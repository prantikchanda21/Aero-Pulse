import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=mkdtempSync(join(tmpdir(),'aeropulse-'));
try {
 const cmd=process.platform==='win32'?'tsc.cmd':'tsc';
 execFileSync(cmd,['--strict','--target','ES2022','--module','commonjs','--lib','ES2022,DOM','--outDir',dir,'src/types/airQuality.ts','src/data/cityPresets.ts','src/utils/aqiEngine.ts','src/utils/security.ts','src/utils/routing.ts','src/services/apiClient.ts'],{stdio:'inherit',shell:process.platform==='win32'});
 execFileSync(process.execPath,['tests/core.cjs',dir],{stdio:'inherit'});
 execFileSync(process.execPath,['tests/regression.cjs',dir],{stdio:'inherit'});
}finally{rmSync(dir,{recursive:true,force:true});}
