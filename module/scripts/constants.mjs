/**
 * Constantes compartilhadas do módulo RPG-Up Adventure Builder.
 */

export const MODULE_ID = "rpg-up-adventure-builder";
export const SCHEMA_VERSION = "1.0.0";

export const SETTING_KEYS = Object.freeze({
  SHOW_PAGE_REFS: "showPageRefs",
  DEFAULT_PACK_PREFIX: "defaultPackPrefix"
});

export const BLOCK_TYPES = Object.freeze([
  "narrative",
  "gm_secret",
  "check",
  "dialogue",
  "encounter",
  "heading",
  "text",
  "callout",
  "quote",
  "table",
  "page_ref"
]);

export const REF_TOKEN_PATTERN = /\[\[ref:([a-z0-9][a-z0-9-_\/]*)(?:\|([^\]]+))?\]\]/gi;
