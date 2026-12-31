import { isBlocked } from './util.js';
import { tr } from './i18n.js';
/** An error whose words are meant for the person using the site. */
export class Friendly extends Error { constructor(msg, values) { super(tr(msg, values)); this.name = 'Friendly'; } }
export function checkPrompt(s) { if (isBlocked(s)) throw new Friendly('Make Anything does not make sexual or nude content. Try a different idea.'); }
