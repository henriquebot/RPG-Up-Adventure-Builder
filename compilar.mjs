import {compilePack, extractPack} from "@foundryvtt/foundryvtt-cli";
import {marked} from "marked";
import {strict as assert} from "node:assert";
import {createHash} from "node:crypto";
import fs from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const read = p => fs.readFileSync(p, "utf8");
const json = p => JSON.parse(read(p));
const mod = json("module.json");
const check = process.argv.includes("--check");
const temp = fs.mkdtempSync(join(tmpdir(), "fronteira-"));
const groups = {capitulos: ["1","2","3","4","5"], pistas: ["d","f","p","c"]};
const id = key => createHash("sha256").update(mod.id+"/"+key).digest("hex").slice(0,16);
const entries = new Map();
const ids = new Set();
const lang = json(mod.languages[0].path).ADVENTURE;
let links = 0;
function unique(key) {
  const value = id(key);
  assert(!ids.has(value));
  ids.add(value);
  return value;
}

try {
  assert.deepEqual(mod.packs.map(p => p.name), Object.keys(groups));
  for (const pack of mod.packs) {
    assert.equal(pack.path, "packs/"+pack.name);
    assert.equal(pack.type, "JournalEntry");
    assert.equal(pack.ownership.PLAYER, "NONE");
    const source = read("src/"+pack.name+".md");
    assert(!/drive\.google|dropbox|Gibarel|\bG1\b|Adventure Builder|Ahruukar|\bundefined\b/i.test(source));
    const docs = source.trim().split(/^# /m).slice(1);
    assert.equal(docs.length, groups[pack.name].length);
    docs.forEach((doc,i) => {
      const [title,...parts] = doc.trim().split(/^## /m);
      assert(parts.length > 0);
      const key = groups[pack.name][i];
      if (pack.name==="capitulos") assert(title.trim().endsWith(lang["Chapter"+key]));
      else assert(!/\[\[|Arcanismo|Só para o mestre|PVs?\b|Mestre da sessão/i.test(doc));
      entries.set(key,{pack, title:title.trim(), parts, _id:unique(key)});
    });
  }
  for (const pack of mod.packs) {
    const dir = join(temp,"src",pack.name);
    const copy = join(temp,"db",pack.name);
    const out = join(temp,"json",pack.name);
    fs.mkdirSync(dir,{recursive:true});
    const expected = new Map();
    for (const key of groups[pack.name]) {
      const {_id, title, parts} = entries.get(key);
      const pages = parts.map((part,i) => {
        const [name,...lines] = part.trim().split("\n");
        const pid = unique(key+"/"+i);
        const content = marked.parse(lines.join("\n")).replace(/\[\[(\w+)\]\]/g,(_,target)=>{
          const dest=entries.get(target);
          assert(dest,"Destino inválido "+target);
          links++;
          return "@UUID[Compendium."+mod.id+"."+dest.pack.name+".JournalEntry."+dest._id+"]{"+dest.title+"}";
        });
        assert(content.trim().length && !content.includes("[["));
        return {_key:"!journal.pages!"+_id+"."+pid,_id:pid,name,type:"text",
          title:{show:true,level:1},text:{format:1,content},sort:100000*(i+1),flags:{}};
      });
      const doc = {_key:"!journal!"+_id,_id,name:title,pages,categories:[],folder:null,sort:0,
        ownership:{default:0},flags:{}};
      expected.set(_id,doc);
      fs.writeFileSync(join(dir,key+".json"),JSON.stringify(doc,null,2));
    }
    if (!check) {
      fs.rmSync(pack.path,{recursive:true,force:true});
      await compilePack(dir,pack.path);
      for (const f of ["LOCK","LOG","LOG.old"]) fs.rmSync(join(pack.path,f),{force:true});
    }
    fs.cpSync(pack.path,copy,{recursive:true});
    await extractPack(copy,out);
    for (const file of fs.readdirSync(out)) {
      const actual=json(join(out,file));
      assert.deepEqual(actual,expected.get(actual._id));
      expected.delete(actual._id);
    }
    assert.equal(expected.size,0);
  }
  assert(links>0);
  console.log(entries.size+" diários, "+(ids.size-entries.size)+" páginas, "+links+" links verificados.");
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
