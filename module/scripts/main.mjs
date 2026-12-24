/**
 * Entrypoint ESM do módulo RPG-Up Adventure Builder (Foundry VTT V14 + dnd5e 6.1.x).
 */

import { MODULE_ID, SETTING_KEYS } from "./constants.mjs";
import { listJournalPacks } from "./compendium.mjs";
import { importAdventurePayload, resolveRefTokens, validateImportPayload } from "./importer.mjs";
import { AdventureImporterApp } from "./apps/importer-app.mjs";

function registerSettings() {
  game.settings.register(MODULE_ID, SETTING_KEYS.SHOW_PAGE_REFS, {
    name: game.i18n.localize("RPGUP.Settings.ShowPageRefs.Name"),
    hint: game.i18n.localize("RPGUP.Settings.ShowPageRefs.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => applyPageRefPreference(value)
  });

  game.settings.register(MODULE_ID, SETTING_KEYS.DEFAULT_PACK_PREFIX, {
    name: game.i18n.localize("RPGUP.Settings.DefaultPackPrefix.Name"),
    hint: game.i18n.localize("RPGUP.Settings.DefaultPackPrefix.Hint"),
    scope: "world",
    config: true,
    type: String,
    default: "rpgup"
  });
}

function applyPageRefPreference(showPageRefs) {
  document.body?.classList.toggle("rpgup-hide-page-refs", !showPageRefs);
}

function registerPublicApi() {
  const moduleRef = game.modules.get(MODULE_ID);
  if (!moduleRef) return;

  moduleRef.api = Object.freeze({
    openImporter: () => new AdventureImporterApp().render({ force: true }),
    importPayload: importAdventurePayload,
    validatePayload: validateImportPayload,
    resolveRefTokens,
    listJournalPacks
  });
}

Hooks.once("init", () => {
  registerSettings();
  console.log(`[${MODULE_ID}] Inicializado para Foundry VTT ${game.version}.`);
});

Hooks.once("ready", () => {
  registerPublicApi();
  applyPageRefPreference(game.settings.get(MODULE_ID, SETTING_KEYS.SHOW_PAGE_REFS));
});

Hooks.on("renderJournalDirectory", (_app, html) => {
  if (!game.user?.isGM) return;

  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;

  const headerActions = root.querySelector(".header-actions");
  if (!headerActions || headerActions.querySelector(`[data-action="${MODULE_ID}-open-importer"]`)) {
    return;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "rpgup-header-button";
  button.dataset.action = `${MODULE_ID}-open-importer`;
  button.innerHTML = `<i class="fa-solid fa-book-open"></i> <span>${game.i18n.localize("RPGUP.Buttons.OpenImporter")}</span>`;
  button.addEventListener("click", () => {
    new AdventureImporterApp().render({ force: true });
  });

  headerActions.appendChild(button);
});
