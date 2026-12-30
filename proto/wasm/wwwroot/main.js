import { dotnet } from './_framework/dotnet.js';
try {
  const rt = await dotnet.create();
  const cfg = rt.getConfig();
  const ex = await rt.getAssemblyExports(cfg.mainAssemblyName);
  rt.runMain(cfg.mainAssemblyName, []);
  window.go = async u => { const r = await ex.Api.Run(new URL(u, location).href); return r + ' heapMB ' + (rt.localHeapViewU8().length >> 20); };
  window.ready = true; console.log('ready');
} catch (e) { console.log('ERR ' + e + (e.stack||'')); }
