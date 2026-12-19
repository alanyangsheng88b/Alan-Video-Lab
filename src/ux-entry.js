import {hasOverviewRoute} from './ux-project-entry.mjs';

// Keep Three.js, WebGL setup, private sample downloads, and editor state
// out of Project Overview. The original editor entry still owns all edits.
if(hasOverviewRoute(location.search)){
 import('./ux-project-overview.js').then(({startProjectOverview})=>startProjectOverview());
}else{
 import('./editor.js');
}
