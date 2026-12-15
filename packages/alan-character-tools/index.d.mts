import type { createCommandEngine } from '../alan-character-command/index.mjs';
export type ToolPermission='query'|'preview'|'edit'|'publish';
export type ToolExportFormat='project'|'character.glb'|'motion.glb'|'release.zip';
export interface CharacterToolDefinition {name:string;description:string;permission:ToolPermission;inputSchema:{type:'object';properties:Record<string,unknown>;required:string[];additionalProperties:false}}
export const CHARACTER_TOOLS:readonly CharacterToolDefinition[];
export function createCharacterToolSession(engine:ReturnType<typeof createCommandEngine>,options?:{
 permission?:ToolPermission;external?:boolean;hostAuthenticated?:boolean;externalWrite?:boolean;scope?:Parameters<ReturnType<typeof createCommandEngine>['preview']>[1] extends infer P ? NonNullable<P> extends {scope?:infer S} ? S : never : never;
 exporter?:(format:ToolExportFormat,snapshot:ReturnType<ReturnType<typeof createCommandEngine>['snapshot']>)=>unknown|Promise<unknown>
}):{
 readonly tools:readonly CharacterToolDefinition[];
 call(name:string,input?:Record<string,unknown>):Promise<unknown>;
 approveProposal(id:string):{id:string;version:number};
 approveExport(format:ToolExportFormat,version:number):void;
 close():void;
};
