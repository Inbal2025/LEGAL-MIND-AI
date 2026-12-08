/* Site videos play from Bunny Stream. Key = the old YouTube id kept in data-yt, value = Bunny video id.
   An id that is not listed here still plays from YouTube. */
(function(){
  var LIB='831703', M={
    'FqiyrGZ0sc0':'21ce1283-6292-4002-8129-ba2450aaccec',
    'P6-ODXEApgA':'d6eeb64b-ab09-42af-aff9-c50fae2d70bc',
    'LuQycvE4-ZU':'4a5bf5a6-2142-4d10-8519-702951a6b78e',
    'A45_TNLnqCc':'344d1afc-957e-4590-8322-8f63a9c5ca7f',
    'Nrw-VDloxgI':'742d5e43-ff4a-4e2c-9c85-2bd6d3e52f37',
    'ToeMGVGqFaE':'4cf7359a-33fb-4bb4-855f-f57cb3c82276',
    'gNbma_Z1SEM':'02472f88-f547-421d-8f5b-2b289c1fdd60',
    'xmaHFI9Sebo':'7f76858f-070e-4178-9548-0d4490a21a10',
    'pPLiSS-4Py8':'ea1a210f-f617-4ba6-be5c-8938f545ba5a',
    'TrBHKV8y8rY':'19df09dc-187b-4fe9-bcb6-ffe63f14f054',
    'EWr39AIafBI':'a4c22b52-0fb2-4aba-901b-0b403388351d',
    'sfr2diEKrwQ':'4fd47844-fa5f-44bd-85d8-5b51415a85f6',
    'NPUtjXrteL8':'1ea3964c-08ab-4f0e-863f-c261a4bf065f',
    '_c_ZPuMsuyg':'0d6c0a59-c9d5-4000-b205-efef633f8667',
    'lbOV0kXcimo':'1605ed16-1945-4be1-97e3-7955355a3469',
    'nv74Od865nM':'38a9a83a-f709-4697-b8d9-c4b3a5e0dd67',
    'rVMwUBa9L9Q':'c0143b2d-8f8f-4e14-8903-4776fcc4eb05',
    'eLG0G8wA-f0':'125ed63e-77cc-4adf-8849-03d4008b0e5f',
    '4DejEpDz464':'151e034c-e69b-40ef-9599-dc8946dbf7eb',
    'mQo8se8O7lk':'cd4704fd-c145-4ca7-a04c-7a7f1ecf68fd',
    'av-WuaAyijo':'ddf00500-7564-4ba0-ab26-d08756ffe1cc'
  };
  window.lmBunny=function(g){return 'https://iframe.mediadelivery.net/embed/'+LIB+'/'+g+'?autoplay=true&preload=true&responsive=true';};
  window.lmVid=function(id){return M[id]?window.lmBunny(M[id]):'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0&modestbranding=1&playsinline=1';};
})();
