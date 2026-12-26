'use strict';
// Resolve Creator's extensionless local TS import in the Node 24 test process.
const {registerHooks}=require('node:module');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(require('node:path').resolve(__dirname,'CueSpin.ts')).href;
registerHooks({resolve(specifier,context,next){
    if(specifier==='./CueSpin')return {shortCircuit:true,url};
    return next(specifier,context);
}});