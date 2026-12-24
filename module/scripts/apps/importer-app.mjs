/**
 * Aplicação V2 (ApplicationV2 + HandlebarsApplicationMixin) para importar payloads
 * JSON de JournalEntries no Foundry VTT V14.
 */

import { MODULE_ID, SETTING_KEYS } from "../constants.mjs";
import { listJournalPacks, normalizePackName } from "../compendium.mjs";
import { importAdventurePayload, validateImportPayload } from "../importer.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class AdventureImporterApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @type {object|null} */
  #payload = null;

  /** @type {string} */
  #fileName = "";

  /** @override */
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-importer`,
    tag: "form",
    classes: ["rpgup-importer"],
    position: {
      width: 560,
      height: "auto"
    },
    window: {
      title: "RPGUP.Importer.Title",
      icon: "fa-solid fa-book-open",
      contentClasses: ["standard-form"],
      resizable: true
    },
    form: {
      handler: AdventureImporterApp.#onSubmit,
      closeOnSubmit: false,
      submitOnChange: false
    },
    actions: {
      cancel: AdventureImporterApp.#onCancel
    }
  };

  /** @override */
  static PARTS = {
    form: {
      template: `modules/${MODULE_ID}/templates/importer.hbs`
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const packs = listJournalPacks();
    const prefix = game.settings.get(MODULE_ID, SETTING_KEYS.DEFAULT_PACK_PREFIX) || "rpgup";
    const suggestedSlug = this.#payload
      ? normalizePackName(`${prefix}-${this.#payload.adventureId}`)
      : "";
    const suggestedLabel = this.#payload
      ? this.#payload.sourceDocument?.label || this.#payload.adventureId
      : "";

    const totalPages = this.#payload
      ? this.#payload.entries.reduce((sum, entry) => sum + (entry.pages?.length ?? 0), 0)
      : 0;

    return {
      ...context,
      hasPayload: Boolean(this.#payload),
      fileName: this.#fileName,
      preview: this.#payload
        ? game.i18n.format("RPGUP.Importer.PreviewSummary", {
            adventureId: this.#payload.adventureId,
            folders: this.#payload.folders.length,
            entries: this.#payload.entries.length,
            pages: totalPages
          })
        : "",
      packs,
      hasPacks: packs.length > 0,
      suggestedSlug,
      suggestedLabel
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const fileInput = this.element.querySelector('input[name="payloadFile"]');
    if (fileInput) {
      fileInput.addEventListener("change", (event) => this.#handleFileChange(event));
    }

    const targetSelect = this.element.querySelector('select[name="target"]');
    if (targetSelect) {
      targetSelect.addEventListener("change", () => this.#updateTargetVisibility());
      this.#updateTargetVisibility();
    }
  }

  #updateTargetVisibility() {
    const targetSelect = this.element.querySelector('select[name="target"]');
    const mode = targetSelect?.value ?? "compendium-new";
    const newGroup = this.element.querySelector("[data-target-group='compendium-new']");
    const existingGroup = this.element.querySelector("[data-target-group='compendium-existing']");

    if (newGroup) newGroup.hidden = mode !== "compendium-new";
    if (existingGroup) existingGroup.hidden = mode !== "compendium-existing";
  }

  /**
   * Lê e valida o arquivo JSON selecionado localmente pelo Mestre.
   * @param {Event} event
   */
  async #handleFileChange(event) {
    const input = /** @type {HTMLInputElement} */ (event.currentTarget);
    const file = input?.files?.[0];
    if (!file) return;

    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      validateImportPayload(parsed);
      this.#payload = parsed;
      this.#fileName = file.name;
      this.render({ parts: ["form"] });
    } catch (error) {
      this.#payload = null;
      this.#fileName = "";
      ui.notifications.error(
        game.i18n.format("RPGUP.Importer.Notifications.Error", { message: error.message })
      );
      this.render({ parts: ["form"] });
    }
  }

  /**
   * Handler de submissão do formulário de importação.
   * @param {SubmitEvent} _event
   * @param {HTMLFormElement} _form
   * @param {foundry.applications.ux.FormDataExtended} formData
   */
  static async #onSubmit(_event, _form, formData) {
    if (!game.user?.isGM) {
      ui.notifications.warn(game.i18n.localize("RPGUP.Importer.Warnings.GmOnly"));
      return;
    }

    if (!this.#payload) {
      ui.notifications.warn(game.i18n.localize("RPGUP.Importer.Warnings.MissingFile"));
      return;
    }

    const data = formData.object;
    const target = String(data.target ?? "compendium-new");
    const packLabel = String(data.packLabel ?? "").trim();
    const packName = normalizePackName(String(data.packName ?? ""));
    const collection = String(data.collection ?? "");
    const onConflict = String(data.onConflict ?? "skip");

    if (target === "compendium-new" && (!packLabel || !packName)) {
      ui.notifications.warn(game.i18n.localize("RPGUP.Importer.Warnings.MissingPackName"));
      return;
    }

    if (target === "compendium-existing" && !collection) {
      ui.notifications.warn(game.i18n.localize("RPGUP.Importer.Warnings.MissingTargetPack"));
      return;
    }

    try {
      const result = await importAdventurePayload(this.#payload, {
        target,
        packLabel,
        packName,
        collection,
        onConflict
      });

      ui.notifications.info(
        game.i18n.format("RPGUP.Importer.Notifications.Success", {
          folders: result.foldersCreated,
          entries: result.entriesCreated + result.entriesUpdated,
          skipped: result.entriesSkipped
        })
      );

      if (result.unresolvedLinks > 0) {
        ui.notifications.warn(
          game.i18n.format("RPGUP.Importer.Notifications.UnresolvedLinks", {
            count: result.unresolvedLinks
          })
        );
      }
      await this.close();
    } catch (error) {
      ui.notifications.error(
        game.i18n.format("RPGUP.Importer.Notifications.Error", { message: error.message })
      );
    }
  }

  static async #onCancel() {
    await this.close();
  }
}
