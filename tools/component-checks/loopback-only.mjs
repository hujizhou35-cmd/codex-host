import net from 'node:net';
import dgram from 'node:dgram';
import {syncBuiltinESMExports} from 'node:module';
import fs from 'node:fs';
const f=process.env.OFFLINE_ALERT;
function fail(type='other'){if(f)fs.appendFileSync(f,(typeof type==='string'&&['path','host','connect','bind','listen','fetch'].includes(type)?type:'other')+'\n');throw Error('outside isolated fixture')}
const trusted=target=>['localhost','127.0.0.1','::1','[::1]'].includes(target);
const socket=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
 const a=Array.isArray(args[0])?args[0]:args,x=a[0];
 if(x&&typeof x==='object'){
  if(x.path&&!x.port&&typeof x.path==='string'){
    if(!x.path.startsWith('\\\\.\\pipe\\')&&!x.path.startsWith('/')&&!x.path.startsWith(process.env.TEMP))return fail('path')
  }else if(x.host&&!trusted(x.host))return fail('host')
 }else if(typeof a[1]==='string'&&!trusted(a[1]))return fail('connect');
 return socket.apply(this,args)
};
const listen=net.Server.prototype.listen;
net.Server.prototype.listen=function(...args){
 const a=args[0];
 if(typeof a==='object'&&a&&!a.path&&!a.handle&&!a.fd){
  if(!trusted(a.host))return fail('bind');
 }else if(typeof a==='number'&&!trusted(args[1]))return fail('listen');
 return listen.apply(this,args);
};
const original=globalThis.fetch;
globalThis.fetch=function(v,...r){const u=new URL(typeof v==='string'?v:v.url||v.href);if(!trusted(u.hostname))return fail('fetch');return original(v,...r)};
dgram.createSocket=()=>fail('other');
syncBuiltinESMExports();
