# KotobaPocket 言葉ポケット

App para aprender japonés desde el móvil, pensada para usarla fuera de casa y sin conexión. Complementa al entrenador «Japonés» de Opus OS en el PC.

**App:** https://adriangl100-ux.github.io/KotobaPocket/ (ábrela en Chrome para Android y pulsa «Instalar app» o «Añadir a pantalla de inicio»).

## Qué hace

- **Hoy**: minutos del día respecto al objetivo, racha y las dos sesiones del bloqueo de juegos de Opus (mañana 05-20 h y noche 20-05 h, 20 min cada una). Un botón empieza la sesión del día.
- **Sesión**: primero aprendes lo nuevo (kana con truco visual, vocabulario, kanji, gramática y frases con audio). Después tienes que escribir todas las respuestas bien: las que fallas vuelven al final. Al terminar, repasas lo que toca con **FSRS**, el algoritmo moderno de Anki.
- **Escenas**: importas un episodio que tengas en el móvil y sus subtítulos japoneses (.srt, .ass o .vtt), y si quieres también la traducción.
  - Reproducción frase a frase: pausa al final de cada frase, repetir, bucle, velocidad a 0,75× o 0,5×.
  - **Escucha primero**: el subtítulo está oculto hasta que termina la frase.
  - Furigana en todas las palabras, solo en las que no sabes, o en ninguna.
  - Los subtítulos para sordos de jimaku.cc se limpian solos: se quitan los nombres de quién habla, las lecturas entre paréntesis y las líneas de música.
  - Tocas una palabra y ves el diccionario JMdict, lo frecuente que es y si ya la sabes.
  - **＋ Tarjeta** guarda la frase, la traducción, una captura del fotograma y el audio de la frase.
  - **Shadowing**: suena la frase, grabas tu voz y luego oyes el original y tu versión.
  - **% de comprensión** de cada episodio y **palabras clave** (las desconocidas que más se repiten).
  - **Prepara el capítulo**: antes de verlo, elige las palabras desconocidas más repetidas y las aprendes en una práctica rápida (se guardan como tarjetas con su frase).
  - **Ajuste de subtítulos**: si van adelantados o atrasados, − / + los mueve 0,1 s. Se guarda por episodio.
  - **Pronuncia**: dices la frase y el reconocimiento de voz del móvil la compara con el original (necesita conexión).
  - **Modo bus**: solo audio, con la pantalla apagada y los controles del auricular o la pantalla de bloqueo. Repite cada frase 1, 2 o 3 veces, salta los silencios largos y puede ir más lento. Cuenta como estudio.
- **Álbum**: todo el temario como un álbum de cromos. Incluye kana (en tabla, con hiragana y katakana separados en básicos, dakuten y combinados), palabras por tema, kanji, gramática, frases y las palabras guardadas de escenas.
  - Cada elemento aparece como por aprender, aprendiendo o dominado. Se puede filtrar y buscar en japonés, romaji o español.
  - Los grupos de kana tienen **Escribir**: escribes con el dedo y cada trazo se comprueba (orden, sentido y posición). Si fallas, te enseña cómo va. Modo Guía (con el kana de fondo) o Memoria (solo el romaji).
  - Cada grupo tiene **Practicar**: es una práctica libre que no toca el calendario de repasos. Lo que aún no habías aprendido se enseña primero y al final puedes añadirlo a tus tarjetas.
- **Minijuegos**: lluvia de kana, contrarreloj de 60 s y parejas, con los kana que ya sabes o con todos. Guardan récord y cuentan como estudio.
- **Sellos**: 21 logros con forma de hanko (racha, kana, palabras, horas, escenas, pronunciación, escritura...). Al conseguir uno sale un aviso.
- **Lectura**: 20 historias graduadas en 4 niveles, con furigana, voz del móvil y traducción por frase. Tocas una palabra para guardarla. Te recomienda la historia que más entiendes sin que sea trivial (i+1). Las frases también tienen **Pronuncia**.
  - **Para ti**: si Opus OS está enlazado, cada noche a las 21:30 escribe en tu PC, con el modelo local de Ollama, una historia corta con las palabras que ya sabes y 2 o 3 nuevas del temario. Llega con la sincronización (empieza cuando sabes 20 kana).
- **Progreso**: minutos de los últimos 14 días, tabla de hiragana y katakana, palabras, kanji y gramática.
- **Apariencia** (Ajustes):
  - 5 temas: 夜 Yoru (noche con neón), 和紙 Washi (papel y tinta), 抹茶 Matcha, 桜 Sakura y 漫画 Manga (blanco y negro con trama).
  - Letra japonesa gótica o mincho, tres tamaños, y fondo con motivo japonés (seigaiha, shippō, pétalos o trama) o liso.
  - Tu nombre en el saludo y tu propio **sello (hanko)**. Se estampa al terminar cada repaso, y los sellos 朝 y 夜 de Hoy se marcan al cumplir los 20 minutos de cada franja.
  - **Animaciones** (Completas, Suaves o Ninguna), con el estilo del portfolio y hechas con GSAP: telón de entrada con 言葉, pantallas que entran deslizándose, tarjetas que aparecen escalonadas al hacer scroll, títulos que suben letra a letra, contadores que suben desde cero, el anillo del día que se rellena y botones que rebotan al pulsarlos. Si el sistema tiene activado «reducir movimiento», se respeta siempre.

Los vídeos, capturas y audios **se quedan en el móvil**: no se suben a ningún sitio.

## Sincronización (Supabase, gratis)

1. Crea un proyecto en [supabase.com](https://supabase.com) (plan gratuito).
2. En **SQL Editor**, pega y ejecuta [`supabase/schema.sql`](supabase/schema.sql).
3. En **Project Settings → API**, copia la *Project URL* y la clave *anon public*.
4. En la app: **⚙ Ajustes → Sincronización → Crear sincronización nueva**.
5. Copia el **código de enlace** (`kp1.…`). Sirve para:
   - otro móvil o la tablet: Ajustes → «pega un código de enlace»;
   - **Opus OS**: añade `KOTOBA_POCKET_LINK=kp1.…` a `opus-dashboard/.env.local` y reinicia Opus. Los minutos del móvil cuentan en el panel Japonés, en el cierre del día y en el bloqueo de juegos, cada uno en su franja.

Guarda el código como una contraseña: quien lo tenga puede leer y escribir tu progreso. La tabla está cerrada con RLS y solo se accede con esa clave, a través de las funciones `kp_pull` y `kp_push`.

Se sincroniza al abrir la app, cada 5 minutos, al volver a tener conexión y al salir de la app. Cada tarjeta, palabra y día guarda su propia fecha de cambio, así que dos dispositivos estudiando sin conexión no se pisan.

## Contraseña de la web

La web es pública. Para que quien abra el enlace no pueda usarla, ponle contraseña:

```bash
npm run password            # pide la contraseña nueva (no se ve al escribir)
git add src/gate.json && git commit -m "fix: contraseña" && git push
```

En cada dispositivo se pide una sola vez. Si la cambias, se vuelve a pedir en todos. `npm run password -- --off` la quita. En el repositorio solo queda una huella PBKDF2, nunca la contraseña. Frena a curiosos, pero no es seguridad fuerte: tus datos no están en la web, sino en tu móvil y en tu Supabase con tu clave.

## Añadir palabras

El temario sale del entrenador de Opus OS. Después de añadir palabras allí:

```bash
npm run content   # regenera public/data/curriculum.json y copia los audios
git commit -am "feat: temario actualizado" && git push
```

Al hacer push, GitHub Actions compila y publica la app. El móvil coge la versión nueva la próxima vez que la abras con conexión.

Las historias están en `public/data/stories.json`.

## Desarrollo

```bash
npm install          # también copia kuromoji a public/kuromoji
npm run dev          # http://localhost:5173/KotobaPocket/
npm test             # vitest
npm run build        # tsc + vite build (PWA con service worker)
```

Para regenerar el diccionario: descarga `JMdict_e.gz` de EDRDG en `vendor-data/` y ejecuta `npm run dict`.

### Estructura

- `src/lib/`: lógica sin interfaz, con tests en `core.test.ts`.
  - `srs.ts`: FSRS y orden del temario.
  - `answer.ts`: comprobar respuestas en romaji, kana o español.
  - `subtitles.ts`: SRT, ASS y VTT.
  - `furigana.ts`
  - `knowledge.ts`: palabras conocidas y % de comprensión.
  - `merge.ts` y `sync.ts`: sincronización.
  - `stats.ts`: tiempo activo de estudio.
  - `media.ts`: captura, grabación de audio y voz.
  - `videos.ts`: OPFS.
- `src/screens/`: pantallas.
- `src/components/`: piezas de interfaz.
- `public/tokenizer-worker.js`: kuromoji en un worker.
- `supabase/schema.sql`: tabla y funciones de la nube.

## Créditos y licencias

- Diccionario **JMdict** © Electronic Dictionary Research and Development Group, [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html). El fichero `public/data/dict.json` es una versión reducida y se distribuye con la misma licencia.
- **kuromoji.js** (Apache-2.0) con el diccionario IPADIC.
- Trazos de los kana de **KanjiVG** © Ulrich Apel, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). `public/data/strokes.json` se genera con `npm run strokes` desde los SVG de KanjiVG y se distribuye con la misma licencia.
- **GSAP** (licencia estándar gratuita de GreenSock/Webflow).
- **ts-fsrs** (MIT), **wanakana** (MIT), **Dexie** (Apache-2.0).
- Ideas de la investigación de apps (Umi, jidoujisho, Migaku, jpdb, Mojio…): solo ideas, ningún código copiado.
