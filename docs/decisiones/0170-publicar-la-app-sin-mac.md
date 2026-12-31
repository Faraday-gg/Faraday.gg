# 0170. La app se firma y se sube desde GitHub, sin Mac

- **Estado:** sin encender
- **Fecha:** 2026-12-30
- **Quién:** Luis, con Claude Code
- **Tema:** app-iphone
- **Nota:** Falta la cuenta de Apple para estrenarla.
- **Completa:** [0152](0152-aplicacion-de-iphone.md)

## Contexto

Ni Luis ni Álvaro tienen Mac, y el repositorio es público.

## Decisión

- Un flujo manual, `.github/workflows/testflight.yml`, con dos trabajos: uno prepara la app **sin ver ninguna clave** y otro, que no ejecuta código del proyecto, la firma y la sube.
- La clave de Apple vive en el entorno `testflight`, solo para `main` y con aprobación de Luis o Álvaro (basta uno).
- Los datos del titular se toman de la web publicada, para no escribirlos en el repositorio. La subida se para si falta alguno.
- Plus no va dentro salvo que se marque su casilla.

## Alternativas descartadas

- **Alquilar un Mac o usar un servicio de compilación:** otro coste y otro sitio con la clave.
- **Subir sola en cada cambio de `main`:** cada versión tiene que probarse en un iPhone.

## Consecuencias

- La clave tiene que ser de equipo y con papel Admin, porque Apple solo firma así en la nube. Sin el entorno protegido no se debe subir.
- Los pasos están en [publicar-app-iphone.md](../publicar-app-iphone.md).
