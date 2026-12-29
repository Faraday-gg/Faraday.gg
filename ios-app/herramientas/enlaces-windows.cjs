// En Windows, crear un enlace simbólico pide permisos especiales y «cap sync ios» se para con EPERM.
// Una «junction» es un enlace de carpeta que no los pide. En macOS y Linux este archivo no hace nada.
const fs = require('fs'), path = require('path');
if (process.platform === 'win32') {
  const original = fs.symlink;
  fs.symlink = (destino, enlace, tipo, listo) => {
    if (typeof tipo === 'function') { listo = tipo; tipo = undefined; }
    if (tipo === 'dir') return original(path.resolve(path.dirname(enlace), destino), enlace, 'junction', listo);
    return original(destino, enlace, tipo, listo);
  };
}
