# STEFANI — guía de marca

## La idea

Una onda apoyada en un renglón. La primera es la música; el segundo, la letra que se lee
mientras suena. Es la única pieza del logo que hace algo que los demás reproductores no
hacen: enseñar lo que se canta.

La onda tiene cinco medias ondas y la base la contiene por ambos lados: la base siempre
más ancha que la onda, nunca igual.

## Color

| Uso | Valor | Notas |
|---|---|---|
| Tinta (onda, nombre) | `#F4F4F6` | Blanco cálido, no blanco puro |
| Acento (renglón) | `#F2A65A` | Ámbar. Solo en la base |
| Fondo | `#0B0B0E` | Negro de la app |
| Acento sobre claro | `#C97C2B` | Ámbar oscurecido para mantener contraste sobre blanco |
| Una tinta | `#000000` | Todo negro; la base también |

El acento vive **solo en el renglón**. Si la onda se pinta de ámbar, el símbolo pierde su
lectura: la base deja de ser el suelo y pasa a competir.

Alternativas de acento probadas: coral `#E86A4C`, cian `#7FD4E8`, violeta `#A78BFA`. Todas
funcionan en la base; ninguna se usa en la onda.

## Tipografía

Inter SemiBold (600), mayúsculas, tracking `0.14em`. El nombre está convertido a contornos
en los lockups: no depende de que la fuente esté instalada.

## Tamaños mínimos

| Versión | Mínimo | Archivo |
|---|---|---|
| Símbolo | 16 px | `final-symbol-small.svg` (menos ondas, trazo más grueso) |
| Símbolo | 32 px | `final-symbol.svg` |
| Lockup horizontal | 120 px de ancho | `final-horizontal.svg` |
| Lockup vertical | 96 px de ancho | `final-stacked.svg` |

Por debajo de 32 px se usa siempre la versión small. A 16 px la versión normal convierte la
base en una mancha.

## Área de respeto

Un margen igual al grosor de la base (13 unidades sobre 256) por cada lado. Nada entra ahí:
ni texto, ni bordes, ni otro logo.

## Usos incorrectos

- No cambiar el orden: la onda siempre encima del renglón.
- No pintar la onda con el acento.
- No añadir degradados, sombras ni biseles.
- No estirar ni comprimir: el símbolo es cuadrado y se escala proporcional.
- No poner el símbolo sobre una foto sin una capa que garantice contraste.
- No reconstruir el nombre con otra tipografía ni con tracking distinto.

## Nota técnica

El master (`final-symbol.svg`) dibuja la onda con `stroke` de 19 y extremos redondeados.
Es una variante basada en trazo: escala y se ve igual en pantalla, pero para cortar en
vinilo, bordar o recortar la silueta hay que expandir el trazo a contorno en el programa de
producción (Ilustrador: Objeto → Expandir; Inkscape: Trazo a contorno).

El nombre de los lockups ya está en contornos, sin dependencia de fuentes.

## Archivos

```
final-symbol.svg            símbolo, color
final-symbol-mono.svg       una tinta
final-symbol-white.svg      blanco sobre cualquier fondo oscuro
final-symbol-black.svg      negro sobre fondo claro
final-symbol-small.svg      versión para 16–32 px
final-horizontal.svg        símbolo + nombre, horizontal
final-stacked.svg           símbolo sobre nombre, vertical
favicon.ico / favicon.svg   navegador
icon-192.png / icon-512.png / maskable-512.png / apple-touch-icon.png
site.webmanifest            manifiesto web
head-snippet.html           etiquetas para el <head>
```
