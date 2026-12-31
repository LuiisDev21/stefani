# Publicar STEFANI en Microsoft Store

El paquete se construye aquí y se valida aquí; el panel de Microsoft solo recibe
un archivo ya comprobado. La única parte que no se puede automatizar es la cuenta
y la ficha, porque dependen de la verificación de identidad de Microsoft.

## 0. Identidad de este producto

Copiada de Partner Center y ya escrita en `build/windows/msix/store.json`:

| Campo | Valor |
|---|---|
| Package/Identity/Name | `Luisdev21.StefaniPlayer` |
| Package/Identity/Publisher | `CN=740C5F58-F7EE-4AC9-88EB-2B3EA681F251` |
| PublisherDisplayName | `Luisdev21` |
| Package Family Name | `Luisdev21.StefaniPlayer_1ja12ssfhswvt` |
| Store ID | `9PKP86RZ54M4` |

El Publisher se copia entero, con el `CN=` y el GUID. Su hash da el sufijo del
PFN; si al calcularlo no sale `1ja12ssfhswvt`, el valor copiado está mal y el
envío fallará con `0x80080204`.

## 1. Cuenta de desarrollador

Se abre en <https://partner.microsoft.com/dashboard/registration>:

- Individual: 19 USD, una vez. Pide documento de identidad y una tarjeta.
- Empresa: 99 USD. Pide además datos fiscales y verificación de la empresa.

La verificación tarda entre unas horas y varios días. Hace falta una cuenta de
Microsoft, no una de trabajo, y activar la doble verificación.

## 2. Reservar el nombre y crear el producto

En Partner Center: **Apps and features → New product → MSIX or PWA app → Reserve
name**. "STEFANI" puede estar ocupado; el panel ofrece alternativas
(`STEFANI Music`, `STEFANI Lyrics`, añadir el nombre del estudio). El nombre
reservado es el que aparece en la Store y no se puede cambiar sin rehacer la
ficha; el ejecutable y el título de la ventana no dependen de él.

Con el producto creado, abre **Product identity** y copia los tres valores:

| Campo del panel | Va en `store.json` como |
|---|---|
| Package/Identity/Name (p. ej. `4321LuisLeonel.STEFANI`) | `identityName` |
| Package/Identity/Publisher (`CN=...`) | `publisher` |
| Package/Properties/PublisherDisplayName | `publisherDisplayName` |

`publisher` incluye el `CN=` y suele acabar en un GUID: se copia entero, sin
recortar. Un `Publisher` que no coincida con el del panel hace que la carga
falle con `0x80080204`.

## 3. Construir el paquete
```powershell
# 1. store.json solo guarda la identidad; la versión sale del release
# 2. compilar, empaquetar y validar (VERSION es la del tag del release)
$env:VERSION = "v1.0.61"
powershell -NoProfile -File scripts\build-msix-store.ps1
```

El script lee `store.json`, escribe `build\windows\msix\AppxManifest.xml`,
sella la misma versión del release en `build/config.yml`, `info.json`,
`Info.plist`, `nfpm.yaml` y el NSIS con `cmd/stampversion`, compila, empaqueta
con `wails3 tool msix`, añade `yt-dlp.exe` al paquete, lo vuelve a cerrar, firma
y abre el resultado para comprobar que lleva `stefani.exe`, `yt-dlp.exe`, la
identidad correcta y el número de versión declarado. Sale
`bin\STEFANI-<versión>.0-amd64.msix` (unos 30 MB: 20.5 del ejecutable y 22.5 de
`yt-dlp.exe`, comprimidos); para `v1.0.61` es `STEFANI-1.0.61.0-amd64.msix`.

**Firma.** Para la Store basta un certificado autofirmado cuyo *subject* sea
exactamente el `Publisher` del panel: Microsoft re-firma el paquete antes de
distribuirlo. El `store-test.pfx` del repositorio sirve solo para pruebas
locales, porque su `CN=Stefani Project` no coincidirá con el panel. Para
generar el definitivo:

```powershell
$c = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=<publisher exacto del panel>" `
     -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(3)
Export-PfxCertificate -Cert $c -FilePath build\windows\msix\store.pfx `
     -Password (ConvertTo-SecureString "una-clave" -Force -AsPlainText)
```

Y se pasa al script con `-CertPath build\windows\msix\store.pfx -CertPassword una-clave`.
El `.pfx` **no se sube al repositorio** (está ignorado): es material de firma.

## 4. Probar el paquete antes de subirlo

Instalar un MSIX autofirmado exige el certificado en el almacén de confianza de
la máquina, y eso pide una consola elevada (una sola vez):

```powershell
# como administrador
Import-Certificate -FilePath build\windows\store-test.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople
Add-AppxPackage -Path bin\STEFANI-1.0.61.0-amd64.msix
```

Después, abrir STEFANI desde el menú Inicio y comprobar:

- arranca y se ve el logo en el icono, la ventana y el menú Inicio;
- la biblioteca carga (estará vacía: el paquete escribe en
  `%LOCALAPPDATA%\Packages\<identidad>\LocalCache\Roaming\stefani`, separado de
  la instalación con NSIS);
- Ajustes → Acerca de dice "Las actualizaciones las instala Microsoft Store" y no
  ofrece el instalador propio;
- se puede importar un archivo y reproducirlo.

Un paquete que arranca aquí y falla en la Store casi siempre es por assets que
faltan o por escrituras fuera de las carpetas permitidas.

## 5. La ficha

Lo que pide el panel, con lo que ya está preparado:

| Campo | Valor |
|---|---|
| Categoría | Música |
| Capturas | `store/screenshots/` (1920×1080, cinco imágenes) |
| Icono del listado | `build/appicon.png` (1024×1024) |
| Descripción corta | Reproductor con letras sincronizadas y traducción |
| Descripción larga | ver abajo |
| Requisitos | Windows 10 1809 o posterior, x64 |
| Clasificación de edad | IARC: rellenar el cuestionario (música, sin contenido violento) |
| Política de privacidad | obligatoria: la app usa la red y guarda ajustes |

Descripción larga sugerida:

> STEFANI es un reproductor de música para quien quiere entender lo que escucha.
> Reproduce tus archivos y tu cuenta de YouTube Music, sigue la letra palabra por
> palabra y muestra, debajo de cada línea, cómo se pronuncia en español y qué
> significa. Con un proveedor de IA configurado añade una traducción con notas
> sobre los sonidos difíciles.
>
> Incluye ecualizador de diez bandas, audio espacial, listas propias e importadas
> y modo inmersivo para leer sin distracciones.
>
> Funciona sin conexión con tus archivos y con las canciones que descargues para uso personal; la cuenta de YouTube Music es opcional.

## 6. Notas para el revisor

Escríbelas en el paso **Notes for certification**; una app como esta se rechaza
por "no se pudo evaluar" si el revisor no sabe qué mirar:

- No hace falta cuenta ni clave: al abrir, "Inicio" tiene canciones de
  demostración que se reproducen sin conexión, con letra y lectura en español.
- La conexión con YouTube Music es opcional y usa el inicio de sesión de Google
  en una ventana propia; no se piden credenciales dentro de la app.
- La traducción con IA requiere una clave del usuario; sin ella la función
  aparece desactivada y no bloquea nada.
- No se piden permisos de administrador.
- Toda la música es del usuario; la app no incluye catálogo. Las descargas
  offline son de uso personal, solo de audio accesible, sin DRM, sin video y
  sin redistribución; el usuario puede eliminarlas y gestionar su carpeta.

## 7. Rechazos típicos

| Error | Causa |
|---|---|
| `0x80080204` | `Identity Name` o `Publisher` no coinciden con el panel |
| `0x800B0109` | el certificado de firma no es válido o no cubre el publisher |
| `0x80073CF0` al instalar | falta el `.cer` en `LocalMachine\TrustedPeople` |
| "El paquete no es compatible" | arquitectura o `MinVersion` del manifest |
| Rechazo de contenido | el revisor no pudo probar la app: faltan las notas |
| Rechazo por actualizaciones | la app intenta instalar un ejecutable propio |

La versión de MSIX tiene cuatro partes y solo puede subir: `1.0.0.0`, luego
`1.0.1.0`, nunca `1.0.0.1`. Cada envío posterior necesita una versión mayor que
la publicada.

## 8. Lo que cambia respecto a la versión con instalador

- **Datos separados.** El MSIX escribe en `%LOCALAPPDATA%\Packages\...\LocalCache\Roaming\stefani`.
  Quien migre desde el instalador NSIS empieza con la biblioteca vacía: hay que
  copiar `%APPDATA%\stefani` a esa ruta, o importar de nuevo.
- **Sin autoactualización.** Dentro del paquete el ejecutable vive en una carpeta
  de solo lectura y Microsoft rechaza que una app se reemplace a sí misma; el
  panel de Ajustes lo dice y oculta el botón.
- **Actualizaciones por la Store**, que tarda de horas a días en publicar cada
  versión. Para algo urgente hace falta el canal directo, que sigue disponible.
- **yt-dlp** viaja dentro del propio paquete, en la raíz junto al ejecutable: la
  app lo encuentra al lado y no necesita bajarlo en un equipo limpio sin Python,
  sin `PATH` y sin red. Por eso el paquete pasa de unos 8 a unos 30 MB. En la
  instalación con NSIS se descarga en el primer uso, verificando la suma que
  publica la versión.

## 9. Publicar una actualización

Cada envío posterior es más corto: el producto, la identidad y la ficha ya existen.

1. **No edites la versión en ningún archivo**: sale del release. El workflow
   define `VERSION: v1.0.<run_number>` y `cmd/stampversion` la
   escribe en `build/config.yml`, `build/windows/info.json`, `Info.plist`,
   `nfpm.yaml`, el NSIS y `ldflags` de las tres plataformas. El MSIX usa esa
   misma versión con el cuarto componente obligatorio en cero
   (`v1.0.61` → `1.0.61.0`). Para construir a mano:
   `$env:VERSION = "v1.0.61"; powershell -NoProfile -File scripts\build-msix-store.ps1`.
2. **Construye**: el script compila, empaqueta, firma y reabre el paquete para
   comprobar identidad y que el manifiesto y `stefani.exe` anuncian la misma
   versión.
3. **Pruébalo** instalando el MSIX nuevo (mismo `Add-AppxPackage`: actualiza
   sobre la versión anterior y conserva los datos).
4. **En Partner Center**: producto → **Update** / **New submission**. La ficha se
   hereda; solo cambian dos cosas:
   - **Packages**: sube el `.msix` nuevo. Si el panel se queja de duplicado,
     elimina antes el paquete anterior de la lista.
   - **Store listings** → *Novedades de esta versión*.
5. **Submit for certification**. Mismo plazo que la primera vez.

Reglas que no se pueden saltar:

- La versión **solo sube**. El esquema `v1.0.<run_number>` del release empieza
  por encima del `1.0.2.0` que ya estaba publicado en la Store y sube en cada
  release; el MSIX conserva la misma numeración con el cuarto dígito en `0`
  (`v1.0.61` → `1.0.61.0`) porque Windows lo exige. Nunca se publica dos veces
  la misma versión.
- Un envío que llegó a certificación **no se reenvía**: se corrige y se sube una
  versión nueva.
- Los dos canales son independientes. Quien instaló desde la Store se actualiza
  por la Store; quien instaló el `.exe` de GitHub no recibe la versión de la
  Store ni al revés. El release de GitHub publica el `.msix` junto a los
  binarios, así que un mismo envío cubre los dos canales cuando coincide la
  versión.

El job `msix` de `.github/workflows/release.yml` construye y firma el mismo
paquete en cada release con `-Version $env:VERSION` y lo publica como
`STEFANI-<versión>.0-amd64.msix`, junto a `SHA256SUMS.txt`, el paquete de
Windows y el APK de Android. El instalador NSIS y el portable se firman con ese
mismo certificado.

## 10. Orden recomendado

1. Cuenta y verificación.
2. Reservar nombre y copiar la identidad.
3. `store.json` + `scripts\build-msix-store.ps1`.
4. Instalar el MSIX en limpio y probarlo.
5. Subir el paquete y rellenar la ficha con las capturas.
6. Enviar a certificación; responder a las notas del revisor si vuelve.
