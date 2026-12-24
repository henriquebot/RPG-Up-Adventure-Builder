/**
 * Importador de pacotes JSON de JournalEntry para Foundry VTT V14.
 * Preserva hierarquia de pastas, categorias de diário (V13/V14), referências
 * às páginas originais e links internos @UUID[...].
 */

import { MODULE_ID, REF_TOKEN_PATTERN, SCHEMA_VERSION } from "./constants.mjs";
import { resolveJournalCompendium, withUnlockedCompendium } from "./compendium.mjs";

/**
 * Valida o formato mínimo do payload de importação gerado por tools/build-journals.mjs.
 * @param {unknown} payload
 */
export function validateImportPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Payload inválido: esperado um objeto JSON.");
  }
  if (payload.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `Versão de schema incompatível: ${String(payload.schemaVersion)} (esperada ${SCHEMA_VERSION}).`
    );
  }
  if (!payload.adventureId || typeof payload.adventureId !== "string") {
    throw new Error("Payload inválido: campo 'adventureId' ausente.");
  }
  if (!Array.isArray(payload.folders) || !Array.isArray(payload.entries)) {
    throw new Error("Payload inválido: campos 'folders' e 'entries' devem ser arrays.");
  }
  if (!payload.refMap || typeof payload.refMap !== "object") {
    throw new Error("Payload inválido: campo 'refMap' ausente.");
  }
  const ids = new Set();
  const parents = new Map();
  function register(row) {
    if (!/^[a-zA-Z0-9]{16}$/.test(row?._id ?? '') || ids.has(row._id) || !row.name?.trim())
      throw Error('ID inválido, repetido ou nome ausente.');
    ids.add(row._id);
  }
  for (const folder of payload.folders) {
    register(folder);
    if (folder.type !== 'JournalEntry') throw Error('Tipo de pasta inválido.');
    parents.set(folder._id,folder.folder);
  }
  for (const start of parents.keys()) {
    const seen = new Set();
    for (let id=start; id!=null; id=parents.get(id)) {
      if(seen.has(id)||!parents.has(id)) throw Error('Hierarquia de pastas inválida.');
      seen.add(id);
    }
  }
  const pages = new Map();
  for(const entry of payload.entries) {
    register(entry);
    if(entry.folder!=null&&!parents.has(entry.folder)) throw Error('Pasta ausente.');
    if(!Array.isArray(entry.pages)||!entry.pages.length) throw Error('Diário sem páginas.');
    pages.set(entry._id,new Set());
    for(const page of entry.pages) {
      register(page);
      pages.get(entry._id).add(page._id);
      if(page.type!=='text'||typeof page.text?.content!=='string') throw Error('Página inválida.');
      if(resolveRefTokens(page.text.content,payload.refMap,null).unresolved) throw Error('Referência ausente.');
    }
  }
  for(const ref of Object.values(payload.refMap)){
    if(!pages.has(ref.entryId)||(ref.pageId&&!pages.get(ref.entryId).has(ref.pageId))) throw Error('Destino de link inválido.');
  }

}

/**
 * Constrói o UUID de destino para um item registrado em refMap.
 * @param {object} refEntry
 * @param {string|null} packCollection
 * @returns {string}
 */
function buildTargetUuid(refEntry, packCollection) {
  const prefix = packCollection ? `Compendium.${packCollection}.` : "";
  if (refEntry.pageId) {
    return `${prefix}JournalEntry.${refEntry.entryId}.JournalEntryPage.${refEntry.pageId}`;
  }
  return `${prefix}JournalEntry.${refEntry.entryId}`;
}

/**
 * Substitui tokens [[ref:slug]] e [[ref:slug|rótulo]] por @UUID[...]{rótulo}.
 * @param {string} html
 * @param {Record<string, {entryId: string, pageId?: string, label?: string}>} refMap
 * @param {string|null} packCollection
 * @returns {{html: string, unresolved: number}}
 */
export function resolveRefTokens(html, refMap, packCollection) {
  if (typeof html !== "string" || !html) {
    return { html: "", unresolved: 0 };
  }

  let unresolved = 0;
  const resolved = html.replace(REF_TOKEN_PATTERN, (match, slug, customLabel) => {
    const target = refMap[slug];
    if (!target || !target.entryId) {
      unresolved += 1;
      return match;
    }
    const uuid = buildTargetUuid(target, packCollection);
    const label = customLabel ?? target.label ?? slug;
    return `@UUID[${uuid}]{${label}}`;
  });

  return { html: resolved, unresolved };
}

/**
 * Ordena pastas garantindo que cada pasta pai seja criada antes de suas filhas.
 * @param {Array<object>} folders
 * @returns {Array<object>}
 */
function sortFoldersByDepth(folders) {
  const byId = new Map(folders.map((folder) => [folder._id, folder]));
  const depthCache = new Map();

  const getDepth = (folder) => {
    if (depthCache.has(folder._id)) return depthCache.get(folder._id);
    if (!folder.folder || !byId.has(folder.folder)) {
      depthCache.set(folder._id, 0);
      return 0;
    }
    const depth = getDepth(byId.get(folder.folder)) + 1;
    depthCache.set(folder._id, depth);
    return depth;
  };

  return [...folders].sort((a, b) => getDepth(a) - getDepth(b) || (a.sort ?? 0) - (b.sort ?? 0));
}

/**
 * Prepara os dados de uma entrada de diário com links @UUID resolvidos.
 * @param {object} entryData
 * @param {Record<string, object>} refMap
 * @param {string|null} packCollection
 * @returns {{entry: object, unresolved: number}}
 */
function prepareEntryForImport(entryData, refMap, packCollection) {
  const cloned = foundry.utils.deepClone(entryData);
  let unresolved = 0;

  if (Array.isArray(cloned.pages)) {
    for (const page of cloned.pages) {
      if (page?.text?.content) {
        const result = resolveRefTokens(page.text.content, refMap, packCollection);
        page.text.content = result.html;
        unresolved += result.unresolved;
      }
    }
  }

  return { entry: cloned, unresolved };
}

/**
 * Importa pastas e JournalEntries para o destino escolhido (compêndio ou mundo).
 * @param {object} payload - Payload gerado por tools/build-journals.mjs.
 * @param {object} [options]
 * @param {"compendium-new"|"compendium-existing"|"world"} [options.target="compendium-new"]
 * @param {string} [options.collection] - ID do compêndio existente ("world.xxx").
 * @param {string} [options.packName] - Slug para criação de novo compêndio.
 * @param {string} [options.packLabel] - Rótulo para criação de novo compêndio.
 * @param {"skip"|"replace"} [options.onConflict="skip"]
 * @returns {Promise<{target: string, foldersCreated: number, entriesCreated: number, entriesSkipped: number, unresolvedLinks: number}>}
 */
export async function importAdventurePayload(payload, options = {}) {
  if (!game.user?.isGM) {
    throw new Error(game.i18n.localize("RPGUP.Importer.Warnings.GmOnly"));
  }

  validateImportPayload(payload);

  const target = options.target ?? "compendium-new";
  const onConflict = options.onConflict ?? "skip";
  if (!["skip","replace"].includes(onConflict)) throw Error("Opção de conflito inválida.");

  if (target === "world") {
    return executeImport(payload, null, onConflict);
  }

  const pack = await resolveJournalCompendium({
    mode: target === "compendium-existing" ? "existing" : "new",
    collection: options.collection,
    name: options.packName,
    label: options.packLabel
  });

  return withUnlockedCompendium(pack, () => executeImport(payload, pack, onConflict));
}

/**
 * Executa a criação efetiva de Folder e JournalEntry no escopo alvo.
 * @param {object} payload
 * @param {foundry.documents.collections.CompendiumCollection|null} pack
 * @param {"skip"|"replace"} onConflict
 */
async function executeImport(payload, pack, onConflict) {
  const packCollection = pack ? pack.collection : null;
  const operationContext = pack ? { pack: packCollection, keepId: true, keepEmbeddedIds: true } : { keepId: true, keepEmbeddedIds: true };

  let foldersCreated = 0;
  let entriesCreated = 0;
  let entriesSkipped = 0;
  let unresolvedLinks = 0;

  const existingFolderIds = new Set(
    pack ? pack.folders.map((folder) => folder.id) : game.folders.filter((f) => f.type === "JournalEntry").map((f) => f.id)
  );

  const orderedFolders = sortFoldersByDepth(payload.folders);
  for (const folder of orderedFolders) {
    if (existingFolderIds.has(folder._id)) continue;
    const created = await CONFIG.Folder.documentClass.createDocuments([folder], operationContext);
    if (created.length > 0) {
      foldersCreated += created.length;
      existingFolderIds.add(folder._id);
    }
  }

  const existingEntryIds = new Set(
    pack ? pack.index.map((entry) => entry._id) : game.journal.map((entry) => entry.id)
  );

  const toCreate = [];
  const toUpdate = [];

  for (const rawEntry of payload.entries) {
    const exists = existingEntryIds.has(rawEntry._id);
    if (exists && onConflict === "skip") {
      entriesSkipped += 1;
      continue;
    }
    const { entry, unresolved } = prepareEntryForImport(rawEntry, payload.refMap, packCollection);
    unresolvedLinks += unresolved;
    if (exists) {
      const previous = pack ? await pack.getDocument(entry._id) : game.journal.get(entry._id);
      if (previous?.flags?.[MODULE_ID]?.adventureId !== payload.adventureId)
        throw Error('O diário existente pertence a outro projeto.');
      const retained = new Set(entry.pages.map(p => p._id));
      if (Array.from(previous.pages.values()).some(p => !retained.has(p.id)))
        throw Error('Atualização omitiria páginas existentes. Use um novo compêndio.');
      delete entry.ownership;
      toUpdate.push(entry);
    } else toCreate.push(entry);
  }

  if (toCreate.length > 0) {
    const createdEntries = await CONFIG.JournalEntry.documentClass.createDocuments(toCreate, operationContext);
    entriesCreated = createdEntries.length;
  }

  const updated = toUpdate.length ? await CONFIG.JournalEntry.documentClass.updateDocuments(toUpdate, pack ? {pack: packCollection} : {}) : [];
  if (updated.length !== toUpdate.length) throw Error('Atualização incompleta.');
  if (unresolvedLinks > 0) {
    console.warn(`[${MODULE_ID}] ${unresolvedLinks} referência(s) [[ref:...]] não resolvida(s) durante a importação.`);
  }

  return {
    target: packCollection ?? "world",
    foldersCreated,
    entriesCreated,
    entriesUpdated: updated.length,
    entriesSkipped,
    unresolvedLinks
  };
}
