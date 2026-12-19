import { mountRoller } from './roller';

const body = document.body as HTMLElement | null;
if (body) mountRoller();
else addEventListener('DOMContentLoaded', mountRoller, { once: true });
