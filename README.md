# escaner-camara

Página de cámara en vivo para el **Escáner EAN → SKU**, para escanear códigos de barra desde el celular como complemento a Google App Script.

Esta página **solo lee códigos de barra** y se los envía a la aplicación que la abrió. No contiene datos de productos, usuarios, SKUs ni credenciales. La búsqueda del SKU, el inicio de sesión y el envío de la lista ocurren en la aplicación principal, dentro de Google Workspace.

## Por qué existe

La aplicación principal corre en Google Apps Script, que se ejecuta dentro de un iframe aislado (sandbox) que no permite usar la cámara en vivo (`getUserMedia`). Por eso la cámara se abre en esta página, publicada con GitHub Pages en un dominio aparte, y los códigos leídos regresan a la aplicación.

## Cómo funciona

1. En la aplicación, el usuario toca **📷 Iniciar cámara** y se abre esta página en una pestaña nueva.
2. La página se presenta ante la aplicación (`postMessage`) y espera su confirmación.
3. El usuario enciende la cámara. Cada código leído se envía a la aplicación, que responde con el resultado: el SKU y el nombre del producto, o el aviso de que el código no está en el maestro.
4. Con **✓ Terminar y volver**, la cámara se apaga, la pestaña se cierra y el usuario vuelve a la aplicación con la lista actualizada.

Si el mismo código queda frente a la cámara, las lecturas repetidas se ignoran durante 2 segundos. Para sumar otra unidad del mismo producto, hay que retirar el código y volver a enfocarlo.

## Archivos

| Archivo | Función |
| --- | --- |
| `index.html` | Interfaz y política de seguridad de contenido (CSP). No tiene scripts en línea. |
| `app.js` | Lógica: cámara, lectura de códigos y comunicación con la aplicación. |
| `html5-qrcode.min.js` | Copia sin modificar de [html5-qrcode](https://github.com/mebjas/html5-qrcode) 2.3.8 (paquete oficial de npm). Solo se usa como respaldo. |
| `LICENSE-html5-qrcode` | Licencia Apache 2.0 de html5-qrcode. |

## Lectores de códigos

La página intenta tres lectores, en este orden:

1. **Lector nativo del navegador** (`BarcodeDetector`, disponible en Chrome para Android). Es el más rápido y no depende de código de terceros.
2. **html5-qrcode alojado en este repositorio**, si el navegador no tiene lector nativo.
3. **html5-qrcode desde jsDelivr**, como última contingencia.

Formatos soportados: EAN-13, EAN-8, UPC-A, UPC-E y Code 128.

## Seguridad

- **Sin datos:** la página no guarda ni descarga información del negocio. Solo recibe de la aplicación el texto del resultado de cada lectura.
- **Validación de origen:** solo acepta mensajes de la ventana que la abrió y de dominios de Google Apps Script (`*.googleusercontent.com`). A su vez, la aplicación solo acepta mensajes de este sitio.
- **Integridad de la librería (SRI):** html5-qrcode se carga con su huella `sha384`, tanto desde este repositorio como desde el CDN. Si el archivo fue alterado, el navegador se niega a ejecutarlo.
- **CSP restrictiva:** solo se ejecuta JavaScript de este repositorio y la URL exacta del CDN de respaldo. No hay scripts en línea, conexiones salientes (`connect-src 'none'`) ni formularios.
- **Sin referrer:** la página no envía su URL de origen a terceros.

Huella de `html5-qrcode.min.js` 2.3.8:

```
SHA-256: 660b12437b1d747e3e68b8be0685c08cb728140110ad213f167b14b66f8b1d8e
SRI:     sha384-c9d8RFSL+u3exBOJ4Yp3HUJXS4znl9f+z66d1y54ig+ea249SpqR+w1wyvXz/lk+
```

## Actualizar la librería

Solo hay que hacerlo ante un aviso de seguridad o una mejora necesaria. No se usa una versión "latest".

1. Descarga la versión nueva desde npm: `npm pack html5-qrcode@<versión>`.
2. Reemplaza `html5-qrcode.min.js` con el archivo del paquete, sin modificarlo.
3. Calcula la nueva huella SRI:
   ```bash
   echo "sha384-$(openssl dgst -sha384 -binary html5-qrcode.min.js | openssl base64 -A)"
   ```
4. Actualiza la constante `SRI` y la URL del CDN en `app.js`, y también en el `Index.html` de la aplicación de Apps Script.
5. Actualiza la URL del CDN en la CSP de `index.html`.
6. Prueba en Android antes de publicar.

## Publicación

GitHub Pages publica desde la rama `main`, carpeta raíz (*Settings → Pages*). La URL resultante debe coincidir con la constante `CAMARA_URL` del `Index.html` de la aplicación de Apps Script.

## Requisitos del dispositivo

- Navegador con acceso a la cámara por HTTPS. Se recomienda Chrome en Android.
- Permiso de cámara concedido para este sitio. Chrome lo pide la primera vez.
- Abrir la aplicación en el navegador, no dentro de otra app (por ejemplo, desde WhatsApp), porque esos navegadores internos pueden bloquear la cámara o la pestaña nueva.
