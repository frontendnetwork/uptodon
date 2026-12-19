import { Parser } from "htmlparser2";

export const normalizeText = (value: string): string => value.replace(/\s+/gu, " ").trim();

export const htmlToText = (html: string): string => {
  let text = "";
  const blocks = new Set(["p", "div", "br", "li", "ul", "ol", "blockquote", "pre", "h1", "h2", "h3", "h4", "h5", "h6"]);
  const parser = new Parser({
    onopentag(name) { if (blocks.has(name)) text += " "; },
    ontext(value) { text += value; },
    onclosetag(name) { if (blocks.has(name)) text += " "; },
  }, { decodeEntities: true });
  parser.end(html);
  return normalizeText(text);
};
