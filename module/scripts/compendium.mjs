/**
 * Helpers para gerenciamento de compêndios de JournalEntry no Foundry VTT V14.
 * Utiliza exclusivamente APIs modernas com namespace completo.
 */

const CompendiumCollection = foundry.documents.collections.CompendiumCollection;

/**
 * Normaliza um texto para slug compatível com identificadores de compêndio.
 * @param {string} value
 * @returns {string}
 */
export function normalizePackName(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Lista todos os compêndios de JournalEntry disponíveis no mundo atual.
 * @returns {Array<{collection: string, label: string, packageName: string, locked: boolean}>}
 */
export function listJournalPacks() {
  return Array.from(game.packs.values())
    .filter((pack) => pack.documentName === "JournalEntry")
    .map((pack) => ({
      collection: pack.collection,
      label: pack.metadata.label,
      packageName: pack.metadata.packageName,
      locked: pack.locked
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

/**
 * Obtém um compêndio de JournalEntry existente ou cria um novo no escopo do mundo.
 * @param {object} options
 * @param {"new"|"existing"} options.mode
 * @param {string} [options.collection] - ID completo ("world.meu-pack").
 * @param {string} [options.name] - Slug do novo compêndio.
 * @param {string} [options.label] - Rótulo visível do novo compêndio.
 * @param {object} [options.ownership] - Permissões padrão por papel.
 * @returns {Promise<CompendiumCollection>}
 */
export async function resolveJournalCompendium(options) {
  if (options.mode === "existing") {
    const pack = game.packs.get(options.collection);
    if (!pack || pack.documentName !== "JournalEntry") {
      throw new Error(`Compêndio de JournalEntry não encontrado: ${options.collection}`);
    }
    return pack;
  }

  const name = normalizePackName(options.name);
  const label = String(options.label ?? "").trim();
  if (!name || !label) {
    throw new Error("Informe um rótulo e identificador válidos para criar o compêndio.");
  }

  const existingWorldPack = game.packs.get(`world.${name}`);
  if (existingWorldPack) {
    if (existingWorldPack.documentName !== "JournalEntry") {
      throw new Error(`O compêndio world.${name} já existe com tipo ${existingWorldPack.documentName}.`);
    }
    throw Error("Compêndio já existe. Selecione um compêndio existente ou altere o identificador.");
  }

  const metadata = {
    name,
    label,
    type: "JournalEntry",
    ownership: options.ownership ?? {
      PLAYER: "NONE",
      TRUSTED: "NONE",
      ASSISTANT: "OWNER"
    }
  };

  return CompendiumCollection.createCompendium(metadata);
}

/**
 * Executa uma função garantindo que o compêndio esteja desbloqueado durante a operação
 * e restaura o estado anterior de bloqueio ao finalizar.
 * @template T
 * @param {CompendiumCollection} pack
 * @param {() => Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withUnlockedCompendium(pack, callback) {
  const wasLocked = Boolean(pack.locked);
  if (wasLocked) {
    await pack.configure({ locked: false });
  }
  try {
    return await callback();
  } finally {
    if (wasLocked) {
      await pack.configure({ locked: true });
    }
  }
}
