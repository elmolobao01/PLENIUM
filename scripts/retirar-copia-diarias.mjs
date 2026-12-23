// Limpeza local opcional para quem sobrepõe arquivos. Não acessa o banco.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,unlinkSync} from 'node:fs';
const files={
  "src/app/portal/hotel-matrix-copy.jsx": "84d46d00824cce56828ae9550481867e3ebc1422434fc86f03f27ceb4bb309c8",
  "src/app/portal/hotel-matrix-copy.mjs": "d3c267c726a6e7750b5e35eb6eab1b4d37f512074f6bfacc64c7b9c9746202ca"
};
const paths=[];
for(const [name,expected] of Object.entries(files)){
 const path=new URL('../'+name,import.meta.url);
 if(!existsSync(path))continue;
 const raw=readFileSync(path).toString().replaceAll('\r\n','\n');
 if(createHash('sha256').update(raw).digest('hex')!==expected &&createHash('sha256').update(readFileSync(path)).digest('hex')!==expected)
   throw Error('Arquivo divergente. Confira antes de remover '+name);
 paths.push(path);
}
for(const file of paths){unlinkSync(file);console.log('Removido',file.pathname)}
