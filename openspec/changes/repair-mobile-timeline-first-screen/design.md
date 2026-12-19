The landscape split keeps its existing preview, navigation, lane scroller,
and full/collapsed/focus/advanced handling. Override the mobile bottom-toolbar
flex order only for the normal Claude editing view in short landscape. The
toolbar precedes ruler and tracks in the original DOM and Claude design; CSS
aligns its presentation with this order. There is no DOM reparent, cloned
control, focus change, size reduction, or affected portrait/desktop style.
