export function objectCode(id){let h=2166136261;for(const c of id){h=Math.imul(h^c.charCodeAt(0),16777619)}return (h>>>0)%16777215+1}
