import {layoutMotionFor,acquireMotionLease} from './apps/web-ui/packages/client/ui-primitives/src/layout-motion-gate.ts';
export const begin=host=>{host.setAttribute('data-width-dragging','true');return acquireMotionLease(host,'fixture-resize')};
export const moving=host=>layoutMotionFor(host).active;
export const end=(host,release)=>{host.removeAttribute('data-width-dragging');release()};