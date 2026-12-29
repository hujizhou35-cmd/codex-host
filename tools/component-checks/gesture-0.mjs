import {isShellResizing} from './apps/web-ui/packages/client/ui-primitives/src/shell-resize.ts';
export const begin=host=>{host.setAttribute('data-width-dragging','true');return null};
export const moving=host=>isShellResizing(host);
export const end=host=>host.removeAttribute('data-width-dragging');