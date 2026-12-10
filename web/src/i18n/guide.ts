/**
 * The /guide page's words in every language (pages/guide.tsx). Rich text uses rich.tsx markup:
 * **bold** for buttons and menus, `code` for paths and commands, [text](/link) for links.
 * The FAQ itself is in cloud/src/shared/guide.ts (search engines read the same answers).
 */
import type { Lang } from ".";

type Platform = "pc" | "mac" | "linux" | "console";
export interface GuideText {
  stages: [string, string, string]; wealth: [string, string, string, string];
  pickInGame: string;
  platforms: Record<Platform, { label: string; title: string; lead: string; steps: [string, string][]; help?: string; actions: string[] }>;
  kicker: string; title: string; lead: string; findFilter: string;
  installTitle: string; installLead: string; cantFind: string;
  strictTitle: string; strictLead: string; where: string; worth: string; strictness: string; recommended: (s: string) => string;
  picked: (pick: string, suggested: string) => string; startWith: (pick: string) => string; busy: (s: string) => string; short: (s: string) => string;
  filtersAt: (s: string) => string; makeOwn: string;
  habitsTitle: string; habitsLead: string; habits: [string, string][];
  qTitle: string; qLead: string; openConsole: string;
}

export const GUIDE: Record<Lang, GuideText> = {
  en: {
    stages: ["Campaign (acts and interludes)", "Early maps (waystone tier 1 to 10)", "Endgame (tier 11 and up)"],
    wealth: ["Less than 1 Divine Orb", "1 to 5 Divine Orbs", "5 to 100 Divine Orbs", "More than 100 Divine Orbs"],
    pickInGame: "In Path of Exile 2 open **Options**, then **Game**, then **Item Filter**. Choose the filter and press the reload button next to the list. Or type `/itemfilter` and the file name (without .filter) in chat.",
    platforms: {
      pc: {
        label: "Windows PC", title: "Install it on a Windows PC", lead: "Three steps. The desktop app does steps 2 and 3 for you and keeps the filter updated.",
        steps: [
          ["1. Get a filter", "Pick one on [Filters](/filters) (there's one for every class, stage and strictness) or make your own in the [editor](/editor). Every filter has a loot preview, so you can see it before you download."],
          ["2. Put it in your game folder", "Download the **.filter** file and move it to `Documents\\My Games\\Path of Exile 2`. In Chrome or Edge, **Save to game folder** on a filter page or in the editor does this in one click."],
          ["3. Pick it in the game", "{pick}"],
        ],
        actions: ["Get the desktop app for Windows"],
      },
      mac: {
        label: "Mac", title: "Install it on a Mac", lead: "The desktop app does this for you and keeps the filter updated. Or copy the file in yourself: it takes a minute.",
        steps: [
          ["1. Get a filter", "Pick one on [Filters](/filters) or make your own in the [editor](/editor), and press **Download**. The file lands in your Downloads folder."],
          ["2. Find the game's filter folder", "It's usually `~/Documents/My Games/Path of Exile 2` or `~/Library/Application Support/Path of Exile 2`. In Finder press **Cmd+Shift+G** and paste one of them."],
          ["3. Move it in and pick it", "Drag the **.filter** file into that folder. {pick}"],
        ],
        help: "Playing through CrossOver or another Windows layer? The folder is inside the bottle, under `drive_c/users/<you>/Documents/My Games/Path of Exile 2`. Still not sure? Open Terminal and run `find ~ -name poe2_production_Config.ini 2>/dev/null`: the filter goes in the folder it prints. In Chrome or Edge you can also use **Save to game folder**; press **Cmd+Shift+.** in the folder picker to see the hidden Library folder.",
        actions: ["Get the desktop app for Mac", "Playing through GeForce Now? Use the console way"],
      },
      linux: {
        label: "Linux and Steam Deck", title: "Install it on Linux or Steam Deck", lead: "The desktop app runs on Linux and finds the game's folder inside Steam's Proton prefix for you. Or copy the file in by hand.",
        steps: [
          ["1. Get a filter", "Pick one on [Filters](/filters) or make your own in the [editor](/editor), and press **Download**. On Steam Deck, switch to **Desktop Mode** first."],
          ["2. Put it in the Proton folder", "With Steam, the game's folder is `~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2`."],
          ["3. Pick it in the game", "{pick}"],
        ],
        help: "Game in another Steam library? Start from that library's `steamapps` folder instead. Flatpak Steam keeps it under `~/.var/app/com.valvesoftware.Steam/.local/share/Steam`. Still not sure? Run `find ~ -name poe2_production_Config.ini 2>/dev/null` in a terminal: the filter goes in the folder it prints.",
        actions: ["Get the desktop app for Linux"],
      },
      console: {
        label: "PlayStation and Xbox", title: "Use it on PlayStation or Xbox", lead: "Consoles can't load files, so the filter goes on your pathofexile.com account and the game picks it up from there. You need a computer or phone for a few minutes.",
        steps: [
          ["1. Copy the filter", "Open your filter in the [editor](/editor) (or press **Customize it** on any filter), then **Export** › **For Xbox or PlayStation** › **Copy the filter text**."],
          ["2. Paste it on pathofexile.com", "Sign in at [pathofexile.com](https://www.pathofexile.com) with the account linked to your console (link it once under **Manage Account** › **Secondary Login**). Open your profile's **Item Filters** tab, create a filter for Path of Exile 2, paste and save."],
          ["3. Pick it in the game", "On the console open **Options** › **Game** › **Item Filter** and choose the filter by the name you gave it. To update it later, paste the new text over the old one on pathofexile.com."],
        ],
        actions: ["Step-by-step console guide with pictures"],
      },
    },
    kicker: "Two minutes, start to finish", title: "How to install a loot filter",
    lead: "Step-by-step for Windows, Mac, Linux, Steam Deck, PlayStation and Xbox. Then choose the right strictness and keep your filter current. Everything here is free.",
    findFilter: "Find a filter", installTitle: "Install it", installLead: "Pick what you play on. Every way is free.", cantFind: "Can't find the folder?",
    strictTitle: "Which strictness should I pick?",
    strictLead: "Stricter filters hide more of the cheap stuff. Tell me where you are and how rich you are and I'll suggest one, or pick any of the seven yourself.",
    where: "Where are you?", worth: "Roughly how much are your items worth?", strictness: "Strictness", recommended: (s) => `Recommended: ${s}`,
    picked: (p, s) => `You picked **${p}** (I'd suggest ${s} for this).`, startWith: (p) => `Start with **${p}**.`,
    busy: (s) => ` If the screen feels busy, try ${s}.`, short: (s) => ` If you're short of currency, try ${s}.`,
    filtersAt: (s) => `Filters at ${s}`, makeOwn: "Make my own",
    habitsTitle: "Good habits", habitsLead: "What experienced players do with their filters.",
    habits: [
      ["Hold Alt to see hidden loot", "Hidden items are still on the ground. Hold Alt (L3 on a controller) to show them while you hold it."],
      ["Go stricter as you get richer", "Start the campaign on II Brazier, then move up a strictness or two in maps. One click in the editor, and your own changes stay."],
      ["Keep it up to date", "Update after patches and as you get richer. The desktop app does it in the background for free."],
      ["Turn sounds down for cheap drops", "Keep loud sounds for drops that matter, so you notice them. The editor changes any sound in one click."],
    ],
    qTitle: "Questions", qLead: "What players ask most about loot filters.", openConsole: "Open the console guide",
  },
  pt: {
    stages: ["Campanha (atos e interlúdios)", "Primeiros mapas (waystone tier 1 a 10)", "Endgame (tier 11 em diante)"],
    wealth: ["Menos de 1 Divine Orb", "1 a 5 Divine Orbs", "5 a 100 Divine Orbs", "Mais de 100 Divine Orbs"],
    pickInGame: "No Path of Exile 2, abra **Opções**, depois **Jogo**, depois **Filtro de itens**. Escolha o filtro e aperte o botão de recarregar ao lado da lista. Ou digite `/itemfilter` e o nome do arquivo (sem .filter) no chat.",
    platforms: {
      pc: {
        label: "PC com Windows", title: "Instalar num PC com Windows", lead: "Três passos. O app para PC faz os passos 2 e 3 por você e mantém o filtro atualizado.",
        steps: [
          ["1. Pegue um filtro", "Escolha um em [Filtros](/filters) (tem um para cada classe, fase e rigor) ou faça o seu no [editor](/editor). Todo filtro tem prévia de loot, então você vê antes de baixar."],
          ["2. Coloque na pasta do jogo", "Baixe o arquivo **.filter** e mova para `Documentos\\My Games\\Path of Exile 2`. No Chrome ou Edge, **Save to game folder** numa página de filtro ou no editor faz isso com um clique."],
          ["3. Escolha no jogo", "{pick}"],
        ],
        actions: ["Baixar o app para Windows"],
      },
      mac: {
        label: "Mac", title: "Instalar num Mac", lead: "O app para PC faz isso por você e mantém o filtro atualizado. Ou copie o arquivo você mesmo: leva um minuto.",
        steps: [
          ["1. Pegue um filtro", "Escolha um em [Filtros](/filters) ou faça o seu no [editor](/editor) e aperte **Download**. O arquivo vai para a pasta Downloads."],
          ["2. Ache a pasta de filtros do jogo", "Geralmente é `~/Documents/My Games/Path of Exile 2` ou `~/Library/Application Support/Path of Exile 2`. No Finder, aperte **Cmd+Shift+G** e cole um deles."],
          ["3. Mova e escolha", "Arraste o arquivo **.filter** para essa pasta. {pick}"],
        ],
        help: "Joga pelo CrossOver ou outra camada do Windows? A pasta fica dentro da garrafa, em `drive_c/users/<você>/Documents/My Games/Path of Exile 2`. Ainda em dúvida? Abra o Terminal e rode `find ~ -name poe2_production_Config.ini 2>/dev/null`: o filtro vai na pasta que aparecer. No Chrome ou Edge também dá para usar **Save to game folder**; aperte **Cmd+Shift+.** no seletor de pastas para ver a pasta Library escondida.",
        actions: ["Baixar o app para Mac", "Joga pelo GeForce Now? Use o jeito do console"],
      },
      linux: {
        label: "Linux e Steam Deck", title: "Instalar no Linux ou Steam Deck", lead: "O app para PC roda no Linux e encontra a pasta do jogo dentro do prefixo Proton da Steam para você. Ou copie o arquivo na mão.",
        steps: [
          ["1. Pegue um filtro", "Escolha um em [Filtros](/filters) ou faça o seu no [editor](/editor) e aperte **Download**. No Steam Deck, mude antes para o **Modo Desktop**."],
          ["2. Coloque na pasta do Proton", "Com a Steam, a pasta do jogo é `~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2`."],
          ["3. Escolha no jogo", "{pick}"],
        ],
        help: "O jogo está em outra biblioteca da Steam? Comece pela pasta `steamapps` dessa biblioteca. A Steam Flatpak guarda em `~/.var/app/com.valvesoftware.Steam/.local/share/Steam`. Ainda em dúvida? Rode `find ~ -name poe2_production_Config.ini 2>/dev/null` num terminal: o filtro vai na pasta que aparecer.",
        actions: ["Baixar o app para Linux"],
      },
      console: {
        label: "PlayStation e Xbox", title: "Usar no PlayStation ou Xbox", lead: "Consoles não carregam arquivos, então o filtro vai para sua conta do pathofexile.com e o jogo pega de lá. Você precisa de um computador ou celular por alguns minutos.",
        steps: [
          ["1. Copie o filtro", "Abra seu filtro no [editor](/editor) (ou aperte **Customize it** em qualquer filtro), depois **Export** › **For Xbox or PlayStation** › **Copy the filter text**."],
          ["2. Cole no pathofexile.com", "Entre no [pathofexile.com](https://www.pathofexile.com) com a conta ligada ao seu console (ligue uma vez em **Manage Account** › **Secondary Login**). Abra a aba **Item Filters** do seu perfil, crie um filtro para Path of Exile 2, cole e salve."],
          ["3. Escolha no jogo", "No console, abra **Opções** › **Jogo** › **Filtro de itens** e escolha o filtro pelo nome que você deu. Para atualizar depois, cole o texto novo por cima do antigo no pathofexile.com."],
        ],
        actions: ["Guia de console passo a passo, com imagens (em inglês)"],
      },
    },
    kicker: "Dois minutos, do começo ao fim", title: "Como instalar um filtro de loot",
    lead: "Passo a passo para Windows, Mac, Linux, Steam Deck, PlayStation e Xbox. Depois, escolha o rigor certo e mantenha seu filtro atualizado. Tudo aqui é grátis.",
    findFilter: "Encontrar um filtro", installTitle: "Instale", installLead: "Escolha onde você joga. Todo jeito é grátis.", cantFind: "Não acha a pasta?",
    strictTitle: "Qual rigor devo escolher?",
    strictLead: "Filtros mais rigorosos escondem mais coisas baratas. Me diga onde você está e quanto tem, e eu sugiro um, ou escolha qualquer um dos sete.",
    where: "Onde você está?", worth: "Quanto valem seus itens, mais ou menos?", strictness: "Rigor", recommended: (s) => `Recomendado: ${s}`,
    picked: (p, s) => `Você escolheu **${p}** (eu sugeriria ${s} para isso).`, startWith: (p) => `Comece com **${p}**.`,
    busy: (s) => ` Se a tela estiver poluída, tente ${s}.`, short: (s) => ` Se faltar currency, tente ${s}.`,
    filtersAt: (s) => `Filtros em ${s}`, makeOwn: "Fazer o meu",
    habitsTitle: "Bons hábitos", habitsLead: "O que jogadores experientes fazem com seus filtros.",
    habits: [
      ["Segure Alt para ver o loot escondido", "Itens escondidos continuam no chão. Segure Alt (L3 no controle) para mostrá-los enquanto segura."],
      ["Fique mais rigoroso conforme enriquece", "Comece a campanha no II Brazier e suba um ou dois níveis de rigor nos mapas. Um clique no editor, e suas mudanças continuam."],
      ["Mantenha atualizado", "Atualize depois dos patches e conforme você enriquece. O app para PC faz isso em segundo plano, de graça."],
      ["Abaixe o som dos drops baratos", "Deixe os sons altos para os drops que importam, para notá-los. O editor muda qualquer som com um clique."],
    ],
    qTitle: "Perguntas", qLead: "O que os jogadores mais perguntam sobre filtros de loot.", openConsole: "Abrir o guia de console (em inglês)",
  },
  es: {
    stages: ["Campaña (actos e interludios)", "Primeros mapas (waystone tier 1 a 10)", "Endgame (tier 11 o más)"],
    wealth: ["Menos de 1 Divine Orb", "De 1 a 5 Divine Orbs", "De 5 a 100 Divine Orbs", "Más de 100 Divine Orbs"],
    pickInGame: "En Path of Exile 2 abre **Opciones**, luego **Juego**, luego **Filtro de objetos**. Elige el filtro y pulsa el botón de recargar junto a la lista. O escribe `/itemfilter` y el nombre del archivo (sin .filter) en el chat.",
    platforms: {
      pc: {
        label: "PC con Windows", title: "Instalarlo en un PC con Windows", lead: "Tres pasos. La app de escritorio hace los pasos 2 y 3 por ti y mantiene el filtro al día.",
        steps: [
          ["1. Consigue un filtro", "Elige uno en [Filtros](/filters) (hay uno para cada clase, etapa y nivel de rigor) o crea el tuyo en el [editor](/editor). Cada filtro tiene vista previa del botín, así lo ves antes de descargarlo."],
          ["2. Ponlo en la carpeta del juego", "Descarga el archivo **.filter** y muévelo a `Documentos\\My Games\\Path of Exile 2`. En Chrome o Edge, **Save to game folder** en una página de filtro o en el editor lo hace en un clic."],
          ["3. Elígelo en el juego", "{pick}"],
        ],
        actions: ["Descargar la app para Windows"],
      },
      mac: {
        label: "Mac", title: "Instalarlo en un Mac", lead: "La app de escritorio lo hace por ti y mantiene el filtro al día. O copia el archivo tú mismo: es un minuto.",
        steps: [
          ["1. Consigue un filtro", "Elige uno en [Filtros](/filters) o crea el tuyo en el [editor](/editor) y pulsa **Download**. El archivo va a tu carpeta Descargas."],
          ["2. Busca la carpeta de filtros del juego", "Suele ser `~/Documents/My Games/Path of Exile 2` o `~/Library/Application Support/Path of Exile 2`. En el Finder pulsa **Cmd+Shift+G** y pega una de ellas."],
          ["3. Muévelo y elígelo", "Arrastra el archivo **.filter** a esa carpeta. {pick}"],
        ],
        help: "¿Juegas con CrossOver u otra capa de Windows? La carpeta está dentro de la botella, en `drive_c/users/<tú>/Documents/My Games/Path of Exile 2`. ¿Sigues sin encontrarla? Abre Terminal y ejecuta `find ~ -name poe2_production_Config.ini 2>/dev/null`: el filtro va en la carpeta que aparezca. En Chrome o Edge también puedes usar **Save to game folder**; pulsa **Cmd+Shift+.** en el selector de carpetas para ver la carpeta Library oculta.",
        actions: ["Descargar la app para Mac", "¿Juegas con GeForce Now? Usa el método de consola"],
      },
      linux: {
        label: "Linux y Steam Deck", title: "Instalarlo en Linux o Steam Deck", lead: "La app de escritorio funciona en Linux y encuentra la carpeta del juego dentro del prefijo Proton de Steam. O copia el archivo a mano.",
        steps: [
          ["1. Consigue un filtro", "Elige uno en [Filtros](/filters) o crea el tuyo en el [editor](/editor) y pulsa **Download**. En Steam Deck, cambia antes al **Modo escritorio**."],
          ["2. Ponlo en la carpeta de Proton", "Con Steam, la carpeta del juego es `~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2`."],
          ["3. Elígelo en el juego", "{pick}"],
        ],
        help: "¿El juego está en otra biblioteca de Steam? Empieza desde la carpeta `steamapps` de esa biblioteca. Steam en Flatpak lo guarda en `~/.var/app/com.valvesoftware.Steam/.local/share/Steam`. ¿Sigues sin encontrarla? Ejecuta `find ~ -name poe2_production_Config.ini 2>/dev/null` en una terminal: el filtro va en la carpeta que aparezca.",
        actions: ["Descargar la app para Linux"],
      },
      console: {
        label: "PlayStation y Xbox", title: "Usarlo en PlayStation o Xbox", lead: "Las consolas no cargan archivos, así que el filtro va a tu cuenta de pathofexile.com y el juego lo toma de ahí. Necesitas un ordenador o un móvil unos minutos.",
        steps: [
          ["1. Copia el filtro", "Abre tu filtro en el [editor](/editor) (o pulsa **Customize it** en cualquier filtro), luego **Export** › **For Xbox or PlayStation** › **Copy the filter text**."],
          ["2. Pégalo en pathofexile.com", "Inicia sesión en [pathofexile.com](https://www.pathofexile.com) con la cuenta vinculada a tu consola (vincúlala una vez en **Manage Account** › **Secondary Login**). Abre la pestaña **Item Filters** de tu perfil, crea un filtro para Path of Exile 2, pega y guarda."],
          ["3. Elígelo en el juego", "En la consola abre **Opciones** › **Juego** › **Filtro de objetos** y elige el filtro por el nombre que le diste. Para actualizarlo después, pega el texto nuevo encima del antiguo en pathofexile.com."],
        ],
        actions: ["Guía de consola paso a paso con imágenes (en inglés)"],
      },
    },
    kicker: "Dos minutos, de principio a fin", title: "Cómo instalar un filtro de loot",
    lead: "Paso a paso para Windows, Mac, Linux, Steam Deck, PlayStation y Xbox. Después elige el nivel de rigor adecuado y mantén tu filtro al día. Todo aquí es gratis.",
    findFilter: "Buscar un filtro", installTitle: "Instálalo", installLead: "Elige dónde juegas. Todas las formas son gratis.", cantFind: "¿No encuentras la carpeta?",
    strictTitle: "¿Qué nivel de rigor elijo?",
    strictLead: "Los filtros más estrictos ocultan más cosas baratas. Dime dónde estás y cuánto tienes y te sugiero uno, o elige cualquiera de los siete.",
    where: "¿Dónde estás?", worth: "¿Cuánto valen tus objetos, más o menos?", strictness: "Rigor", recommended: (s) => `Recomendado: ${s}`,
    picked: (p, s) => `Elegiste **${p}** (yo sugeriría ${s} para esto).`, startWith: (p) => `Empieza con **${p}**.`,
    busy: (s) => ` Si la pantalla está saturada, prueba ${s}.`, short: (s) => ` Si te falta currency, prueba ${s}.`,
    filtersAt: (s) => `Filtros en ${s}`, makeOwn: "Hacer el mío",
    habitsTitle: "Buenos hábitos", habitsLead: "Lo que hacen los jugadores con experiencia con sus filtros.",
    habits: [
      ["Mantén Alt para ver el botín oculto", "Los objetos ocultos siguen en el suelo. Mantén Alt (L3 en el mando) para verlos mientras lo mantienes."],
      ["Sube el rigor a medida que te enriqueces", "Empieza la campaña en II Brazier y sube uno o dos niveles en los mapas. Un clic en el editor, y tus cambios se mantienen."],
      ["Mantenlo al día", "Actualízalo después de los parches y a medida que te enriqueces. La app de escritorio lo hace gratis en segundo plano."],
      ["Baja el sonido de los drops baratos", "Guarda los sonidos fuertes para lo que importa, así lo notas. El editor cambia cualquier sonido en un clic."],
    ],
    qTitle: "Preguntas", qLead: "Lo que más preguntan los jugadores sobre los filtros de loot.", openConsole: "Abrir la guía de consola (en inglés)",
  },
  de: {
    stages: ["Kampagne (Akte und Interludien)", "Frühe Maps (Waystone-Tier 1 bis 10)", "Endgame (ab Tier 11)"],
    wealth: ["Weniger als 1 Divine Orb", "1 bis 5 Divine Orbs", "5 bis 100 Divine Orbs", "Mehr als 100 Divine Orbs"],
    pickInGame: "Öffne in Path of Exile 2 **Optionen**, dann **Spiel**, dann **Gegenstandsfilter**. Wähl den Filter und klick auf den Neu-laden-Knopf neben der Liste. Oder tippe `/itemfilter` und den Dateinamen (ohne .filter) in den Chat.",
    platforms: {
      pc: {
        label: "Windows-PC", title: "Auf einem Windows-PC installieren", lead: "Drei Schritte. Die Desktop-App erledigt Schritt 2 und 3 für dich und hält den Filter aktuell.",
        steps: [
          ["1. Filter holen", "Such dir einen unter [Filter](/filters) aus (es gibt einen für jede Klasse, Phase und Strenge) oder bau deinen eigenen im [Editor](/editor). Jeder Filter hat eine Loot-Vorschau, so siehst du ihn vor dem Herunterladen."],
          ["2. In den Spielordner legen", "Lade die **.filter**-Datei herunter und verschiebe sie nach `Dokumente\\My Games\\Path of Exile 2`. In Chrome oder Edge erledigt **Save to game folder** auf einer Filterseite oder im Editor das mit einem Klick."],
          ["3. Im Spiel auswählen", "{pick}"],
        ],
        actions: ["Desktop-App für Windows holen"],
      },
      mac: {
        label: "Mac", title: "Auf einem Mac installieren", lead: "Die Desktop-App erledigt das für dich und hält den Filter aktuell. Oder kopier die Datei selbst rein: Das dauert eine Minute.",
        steps: [
          ["1. Filter holen", "Such dir einen unter [Filter](/filters) aus oder bau deinen eigenen im [Editor](/editor) und klick auf **Download**. Die Datei landet in deinem Download-Ordner."],
          ["2. Den Filterordner des Spiels finden", "Meist ist es `~/Documents/My Games/Path of Exile 2` oder `~/Library/Application Support/Path of Exile 2`. Drück im Finder **Cmd+Shift+G** und füge einen davon ein."],
          ["3. Reinlegen und auswählen", "Zieh die **.filter**-Datei in diesen Ordner. {pick}"],
        ],
        help: "Spielst du über CrossOver oder eine andere Windows-Schicht? Der Ordner liegt in der Bottle unter `drive_c/users/<du>/Documents/My Games/Path of Exile 2`. Immer noch unsicher? Öffne das Terminal und führe `find ~ -name poe2_production_Config.ini 2>/dev/null` aus: Der Filter gehört in den Ordner, den es ausgibt. In Chrome oder Edge geht auch **Save to game folder**; drück im Ordnerdialog **Cmd+Shift+.**, um den versteckten Library-Ordner zu sehen.",
        actions: ["Desktop-App für Mac holen", "Spielst du über GeForce Now? Nimm den Konsolenweg"],
      },
      linux: {
        label: "Linux und Steam Deck", title: "Auf Linux oder dem Steam Deck installieren", lead: "Die Desktop-App läuft unter Linux und findet den Spielordner im Proton-Präfix von Steam für dich. Oder kopier die Datei von Hand.",
        steps: [
          ["1. Filter holen", "Such dir einen unter [Filter](/filters) aus oder bau deinen eigenen im [Editor](/editor) und klick auf **Download**. Auf dem Steam Deck wechselst du vorher in den **Desktopmodus**."],
          ["2. In den Proton-Ordner legen", "Mit Steam ist der Spielordner `~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2`."],
          ["3. Im Spiel auswählen", "{pick}"],
        ],
        help: "Spiel in einer anderen Steam-Bibliothek? Dann fang im `steamapps`-Ordner dieser Bibliothek an. Flatpak-Steam legt es unter `~/.var/app/com.valvesoftware.Steam/.local/share/Steam` ab. Immer noch unsicher? Führe `find ~ -name poe2_production_Config.ini 2>/dev/null` im Terminal aus: Der Filter gehört in den Ordner, den es ausgibt.",
        actions: ["Desktop-App für Linux holen"],
      },
      console: {
        label: "PlayStation und Xbox", title: "Auf PlayStation oder Xbox nutzen", lead: "Konsolen können keine Dateien laden, also kommt der Filter in dein pathofexile.com-Konto, und das Spiel holt ihn von dort. Du brauchst ein paar Minuten einen Computer oder ein Handy.",
        steps: [
          ["1. Filter kopieren", "Öffne deinen Filter im [Editor](/editor) (oder klick bei einem beliebigen Filter auf **Customize it**), dann **Export** › **For Xbox or PlayStation** › **Copy the filter text**."],
          ["2. Auf pathofexile.com einfügen", "Melde dich auf [pathofexile.com](https://www.pathofexile.com) mit dem Konto an, das mit deiner Konsole verknüpft ist (einmal unter **Manage Account** › **Secondary Login** verknüpfen). Öffne in deinem Profil den Tab **Item Filters**, leg einen Filter für Path of Exile 2 an, füge ein und speichere."],
          ["3. Im Spiel auswählen", "Öffne auf der Konsole **Optionen** › **Spiel** › **Gegenstandsfilter** und wähl den Filter unter dem Namen, den du ihm gegeben hast. Zum Aktualisieren fügst du später den neuen Text auf pathofexile.com über den alten ein."],
        ],
        actions: ["Konsolen-Anleitung Schritt für Schritt mit Bildern (Englisch)"],
      },
    },
    kicker: "Zwei Minuten, von Anfang bis Ende", title: "So installierst du einen Lootfilter",
    lead: "Schritt für Schritt für Windows, Mac, Linux, Steam Deck, PlayStation und Xbox. Dann die richtige Strenge wählen und den Filter aktuell halten. Alles hier ist kostenlos.",
    findFilter: "Filter finden", installTitle: "Installieren", installLead: "Wähl, worauf du spielst. Jeder Weg ist kostenlos.", cantFind: "Ordner nicht gefunden?",
    strictTitle: "Welche Strenge soll ich wählen?",
    strictLead: "Strengere Filter verstecken mehr billigen Kram. Sag mir, wo du stehst und wie reich du bist, dann schlage ich dir eine vor, oder wähl selbst eine der sieben.",
    where: "Wo stehst du?", worth: "Wie viel sind deine Gegenstände ungefähr wert?", strictness: "Strenge", recommended: (s) => `Empfohlen: ${s}`,
    picked: (p, s) => `Du hast **${p}** gewählt (ich würde dafür ${s} vorschlagen).`, startWith: (p) => `Fang mit **${p}** an.`,
    busy: (s) => ` Wird der Bildschirm zu voll, probier ${s}.`, short: (s) => ` Fehlt dir Currency, probier ${s}.`,
    filtersAt: (s) => `Filter in ${s}`, makeOwn: "Eigenen bauen",
    habitsTitle: "Gute Gewohnheiten", habitsLead: "Was erfahrene Spieler mit ihren Filtern machen.",
    habits: [
      ["Alt halten für versteckten Loot", "Versteckte Gegenstände liegen weiter am Boden. Halte Alt (L3 am Controller), um sie zu sehen, solange du hältst."],
      ["Strenger werden, je reicher du wirst", "Starte die Kampagne mit II Brazier und geh in Maps eine oder zwei Stufen hoch. Ein Klick im Editor, und deine Änderungen bleiben."],
      ["Aktuell halten", "Aktualisiere nach Patches und wenn du reicher wirst. Die Desktop-App macht das kostenlos im Hintergrund."],
      ["Leise Töne für billige Drops", "Heb laute Töne für Drops auf, die zählen, damit du sie bemerkst. Der Editor ändert jeden Ton mit einem Klick."],
    ],
    qTitle: "Fragen", qLead: "Was Spieler am häufigsten zu Lootfiltern fragen.", openConsole: "Konsolen-Anleitung öffnen (Englisch)",
  },
  ru: {
    stages: ["Кампания (акты и интерлюдии)", "Ранние карты (waystone тир 1–10)", "Эндгейм (тир 11 и выше)"],
    wealth: ["Меньше 1 Divine Orb", "От 1 до 5 Divine Orb", "От 5 до 100 Divine Orb", "Больше 100 Divine Orb"],
    pickInGame: "В Path of Exile 2 откройте **Настройки**, затем **Игра**, затем **Фильтр предметов**. Выберите фильтр и нажмите кнопку перезагрузки рядом со списком. Или напишите в чат `/itemfilter` и имя файла (без .filter).",
    platforms: {
      pc: {
        label: "ПК с Windows", title: "Установка на ПК с Windows", lead: "Три шага. Приложение для ПК сделает шаги 2 и 3 за вас и будет обновлять фильтр.",
        steps: [
          ["1. Возьмите фильтр", "Выберите его в разделе [Фильтры](/filters) (есть для любого класса, этапа и строгости) или сделайте свой в [редакторе](/editor). У каждого фильтра есть превью лута, так что вы увидите его до скачивания."],
          ["2. Положите его в папку игры", "Скачайте файл **.filter** и переместите в `Документы\\My Games\\Path of Exile 2`. В Chrome или Edge кнопка **Save to game folder** на странице фильтра или в редакторе сделает это в один клик."],
          ["3. Выберите его в игре", "{pick}"],
        ],
        actions: ["Скачать приложение для Windows"],
      },
      mac: {
        label: "Mac", title: "Установка на Mac", lead: "Приложение для ПК сделает это за вас и будет обновлять фильтр. Или скопируйте файл сами: это минута.",
        steps: [
          ["1. Возьмите фильтр", "Выберите его в разделе [Фильтры](/filters) или сделайте свой в [редакторе](/editor) и нажмите **Download**. Файл окажется в папке «Загрузки»."],
          ["2. Найдите папку фильтров игры", "Обычно это `~/Documents/My Games/Path of Exile 2` или `~/Library/Application Support/Path of Exile 2`. В Finder нажмите **Cmd+Shift+G** и вставьте один из путей."],
          ["3. Переместите и выберите", "Перетащите файл **.filter** в эту папку. {pick}"],
        ],
        help: "Играете через CrossOver или другую прослойку Windows? Папка лежит внутри бутылки: `drive_c/users/<вы>/Documents/My Games/Path of Exile 2`. Всё ещё не уверены? Откройте Терминал и выполните `find ~ -name poe2_production_Config.ini 2>/dev/null`: фильтр кладётся в папку, которую он выведет. В Chrome или Edge можно также нажать **Save to game folder**; в окне выбора папки нажмите **Cmd+Shift+.**, чтобы увидеть скрытую папку Library.",
        actions: ["Скачать приложение для Mac", "Играете через GeForce Now? Используйте способ для консолей"],
      },
      linux: {
        label: "Linux и Steam Deck", title: "Установка на Linux или Steam Deck", lead: "Приложение для ПК работает в Linux и само находит папку игры внутри префикса Proton в Steam. Или скопируйте файл вручную.",
        steps: [
          ["1. Возьмите фильтр", "Выберите его в разделе [Фильтры](/filters) или сделайте свой в [редакторе](/editor) и нажмите **Download**. На Steam Deck сначала перейдите в **режим рабочего стола**."],
          ["2. Положите его в папку Proton", "В Steam папка игры: `~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2`."],
          ["3. Выберите его в игре", "{pick}"],
        ],
        help: "Игра в другой библиотеке Steam? Начните с папки `steamapps` этой библиотеки. Steam из Flatpak хранит всё в `~/.var/app/com.valvesoftware.Steam/.local/share/Steam`. Всё ещё не уверены? Выполните в терминале `find ~ -name poe2_production_Config.ini 2>/dev/null`: фильтр кладётся в папку, которую он выведет.",
        actions: ["Скачать приложение для Linux"],
      },
      console: {
        label: "PlayStation и Xbox", title: "На PlayStation или Xbox", lead: "Консоли не умеют загружать файлы, поэтому фильтр добавляется в аккаунт на pathofexile.com, и игра берёт его оттуда. Понадобится компьютер или телефон на пару минут.",
        steps: [
          ["1. Скопируйте фильтр", "Откройте фильтр в [редакторе](/editor) (или нажмите **Customize it** у любого фильтра), затем **Export** › **For Xbox or PlayStation** › **Copy the filter text**."],
          ["2. Вставьте его на pathofexile.com", "Войдите на [pathofexile.com](https://www.pathofexile.com) с аккаунтом, привязанным к консоли (привяжите один раз в **Manage Account** › **Secondary Login**). Откройте вкладку **Item Filters** в профиле, создайте фильтр для Path of Exile 2, вставьте текст и сохраните."],
          ["3. Выберите его в игре", "На консоли откройте **Настройки** › **Игра** › **Фильтр предметов** и выберите фильтр по имени, которое вы ему дали. Чтобы обновить его позже, вставьте новый текст поверх старого на pathofexile.com."],
        ],
        actions: ["Пошаговое руководство для консолей с картинками (на английском)"],
      },
    },
    kicker: "Две минуты от начала до конца", title: "Как установить фильтр лута",
    lead: "Пошагово для Windows, Mac, Linux, Steam Deck, PlayStation и Xbox. Затем выберите подходящую строгость и держите фильтр актуальным. Всё здесь бесплатно.",
    findFilter: "Найти фильтр", installTitle: "Установка", installLead: "Выберите, на чём играете. Любой способ бесплатен.", cantFind: "Не можете найти папку?",
    strictTitle: "Какую строгость выбрать?",
    strictLead: "Строгие фильтры прячут больше дешёвого лута. Скажите, где вы и насколько богаты, и я предложу вариант, или выберите любой из семи сами.",
    where: "Где вы сейчас?", worth: "Сколько примерно стоят ваши предметы?", strictness: "Строгость", recommended: (s) => `Рекомендую: ${s}`,
    picked: (p, s) => `Вы выбрали **${p}** (я бы предложил ${s}).`, startWith: (p) => `Начните с **${p}**.`,
    busy: (s) => ` Если на экране слишком много всего, попробуйте ${s}.`, short: (s) => ` Если не хватает валюты, попробуйте ${s}.`,
    filtersAt: (s) => `Фильтры уровня ${s}`, makeOwn: "Сделать свой",
    habitsTitle: "Полезные привычки", habitsLead: "Что опытные игроки делают со своими фильтрами.",
    habits: [
      ["Держите Alt, чтобы видеть скрытый лут", "Скрытые предметы остаются на земле. Удерживайте Alt (L3 на геймпаде), чтобы видеть их, пока держите."],
      ["Строже по мере богатства", "Начните кампанию на II Brazier, а на картах поднимите строгость на один-два уровня. Один клик в редакторе, и ваши правки останутся."],
      ["Держите фильтр актуальным", "Обновляйте после патчей и по мере роста богатства. Приложение для ПК делает это бесплатно в фоне."],
      ["Тише для дешёвого лута", "Оставьте громкие звуки для важного лута, чтобы его замечать. Редактор меняет любой звук в один клик."],
    ],
    qTitle: "Вопросы", qLead: "Что игроки чаще всего спрашивают о фильтрах лута.", openConsole: "Открыть руководство для консолей (на английском)",
  },
  ko: {
    stages: ["캠페인(액트와 막간)", "초반 지도(웨이스톤 1~10티어)", "엔드게임(11티어 이상)"],
    wealth: ["Divine Orb 1개 미만", "Divine Orb 1~5개", "Divine Orb 5~100개", "Divine Orb 100개 이상"],
    pickInGame: "패스 오브 엑자일 2에서 **옵션**, **게임**, **아이템 필터**를 차례로 여세요. 필터를 고르고 목록 옆의 새로고침 버튼을 누르세요. 또는 채팅에 `/itemfilter`와 파일 이름(.filter 제외)을 입력하세요.",
    platforms: {
      pc: {
        label: "Windows PC", title: "Windows PC에 설치하기", lead: "세 단계예요. 데스크톱 앱을 쓰면 2단계와 3단계를 대신 해 주고 필터를 최신으로 유지해요.",
        steps: [
          ["1. 필터 고르기", "[필터](/filters)에서 고르거나(직업, 단계, 엄격도마다 있어요) [편집기](/editor)에서 직접 만드세요. 모든 필터에 전리품 미리 보기가 있어서 받기 전에 확인할 수 있어요."],
          ["2. 게임 폴더에 넣기", "**.filter** 파일을 받아 `문서\\My Games\\Path of Exile 2`로 옮기세요. Chrome이나 Edge에서는 필터 페이지나 편집기의 **Save to game folder**로 한 번에 할 수 있어요."],
          ["3. 게임에서 고르기", "{pick}"],
        ],
        actions: ["Windows용 데스크톱 앱 받기"],
      },
      mac: {
        label: "Mac", title: "Mac에 설치하기", lead: "데스크톱 앱이 대신 해 주고 필터를 최신으로 유지해요. 직접 파일을 복사해도 1분이면 돼요.",
        steps: [
          ["1. 필터 고르기", "[필터](/filters)에서 고르거나 [편집기](/editor)에서 직접 만든 뒤 **Download**를 누르세요. 파일은 다운로드 폴더에 저장돼요."],
          ["2. 게임의 필터 폴더 찾기", "보통 `~/Documents/My Games/Path of Exile 2` 또는 `~/Library/Application Support/Path of Exile 2`예요. Finder에서 **Cmd+Shift+G**를 누르고 둘 중 하나를 붙여 넣으세요."],
          ["3. 옮기고 고르기", "**.filter** 파일을 그 폴더로 끌어다 놓으세요. {pick}"],
        ],
        help: "CrossOver 같은 Windows 호환 레이어로 플레이하나요? 폴더는 보틀 안 `drive_c/users/<사용자>/Documents/My Games/Path of Exile 2`에 있어요. 그래도 모르겠다면 터미널에서 `find ~ -name poe2_production_Config.ini 2>/dev/null`을 실행하세요. 출력된 폴더에 필터를 넣으면 돼요. Chrome이나 Edge에서는 **Save to game folder**도 쓸 수 있어요. 폴더 선택 창에서 **Cmd+Shift+.**을 누르면 숨겨진 Library 폴더가 보여요.",
        actions: ["Mac용 데스크톱 앱 받기", "GeForce Now로 하나요? 콘솔 방식을 쓰세요"],
      },
      linux: {
        label: "Linux와 스팀 덱", title: "Linux나 스팀 덱에 설치하기", lead: "데스크톱 앱은 Linux에서도 작동하고 Steam Proton 접두사 안의 게임 폴더를 알아서 찾아요. 직접 복사해도 돼요.",
        steps: [
          ["1. 필터 고르기", "[필터](/filters)에서 고르거나 [편집기](/editor)에서 직접 만든 뒤 **Download**를 누르세요. 스팀 덱에서는 먼저 **데스크톱 모드**로 바꾸세요."],
          ["2. Proton 폴더에 넣기", "Steam이라면 게임 폴더는 `~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2`예요."],
          ["3. 게임에서 고르기", "{pick}"],
        ],
        help: "게임이 다른 Steam 라이브러리에 있나요? 그 라이브러리의 `steamapps` 폴더에서 시작하세요. Flatpak Steam은 `~/.var/app/com.valvesoftware.Steam/.local/share/Steam`에 있어요. 그래도 모르겠다면 터미널에서 `find ~ -name poe2_production_Config.ini 2>/dev/null`을 실행하세요. 출력된 폴더에 필터를 넣으면 돼요.",
        actions: ["Linux용 데스크톱 앱 받기"],
      },
      console: {
        label: "플레이스테이션과 Xbox", title: "플레이스테이션이나 Xbox에서 쓰기", lead: "콘솔은 파일을 불러올 수 없어서, 필터를 pathofexile.com 계정에 올리면 게임이 거기서 가져와요. 몇 분간 컴퓨터나 휴대폰이 필요해요.",
        steps: [
          ["1. 필터 복사하기", "[편집기](/editor)에서 필터를 열고(또는 아무 필터에서 **Customize it**을 누르고) **Export** › **For Xbox or PlayStation** › **Copy the filter text**를 누르세요."],
          ["2. pathofexile.com에 붙여 넣기", "콘솔과 연결된 계정으로 [pathofexile.com](https://www.pathofexile.com)에 로그인하세요(**Manage Account** › **Secondary Login**에서 한 번만 연결). 프로필의 **Item Filters** 탭을 열고, 패스 오브 엑자일 2용 필터를 만들어 붙여 넣고 저장하세요."],
          ["3. 게임에서 고르기", "콘솔에서 **옵션** › **게임** › **아이템 필터**를 열고 붙인 이름으로 필터를 고르세요. 나중에 업데이트하려면 pathofexile.com에서 새 텍스트를 예전 텍스트 위에 붙여 넣으세요."],
        ],
        actions: ["그림과 함께 보는 콘솔 가이드(영어)"],
      },
    },
    kicker: "처음부터 끝까지 2분", title: "아이템 필터 설치하는 법",
    lead: "Windows, Mac, Linux, 스팀 덱, 플레이스테이션, Xbox용 단계별 안내. 그다음 알맞은 엄격도를 고르고 필터를 최신으로 유지하세요. 모두 무료예요.",
    findFilter: "필터 찾기", installTitle: "설치하기", installLead: "플레이하는 기기를 고르세요. 어떤 방법이든 무료예요.", cantFind: "폴더를 못 찾겠나요?",
    strictTitle: "엄격도는 무엇을 골라야 하나요?",
    strictLead: "엄격한 필터일수록 싼 아이템을 더 많이 숨겨요. 지금 어디쯤인지, 얼마나 부자인지 알려 주면 하나 추천해 드릴게요. 일곱 가지 중 직접 골라도 돼요.",
    where: "지금 어디쯤인가요?", worth: "아이템 가치는 대략 얼마인가요?", strictness: "엄격도", recommended: (s) => `추천: ${s}`,
    picked: (p, s) => `**${p}**를 골랐어요(이 경우엔 ${s}를 추천해요).`, startWith: (p) => `**${p}**로 시작하세요.`,
    busy: (s) => ` 화면이 복잡하면 ${s}를 써 보세요.`, short: (s) => ` 화폐가 부족하면 ${s}를 써 보세요.`,
    filtersAt: (s) => `${s} 필터 보기`, makeOwn: "직접 만들기",
    habitsTitle: "좋은 습관", habitsLead: "숙련된 플레이어들이 필터로 하는 일.",
    habits: [
      ["Alt를 눌러 숨긴 전리품 보기", "숨긴 아이템도 바닥에 그대로 있어요. Alt(컨트롤러는 L3)를 누르고 있으면 보여요."],
      ["부자가 될수록 더 엄격하게", "캠페인은 II Brazier로 시작하고 지도에서 한두 단계 올리세요. 편집기에서 클릭 한 번이면 되고, 직접 바꾼 내용은 그대로 남아요."],
      ["항상 최신으로", "패치 후와 부자가 될 때마다 업데이트하세요. 데스크톱 앱이 백그라운드에서 무료로 해 줘요."],
      ["싼 드롭은 소리를 작게", "중요한 드롭에만 큰 소리를 남겨 두면 놓치지 않아요. 편집기에서 어떤 소리든 클릭 한 번으로 바꿀 수 있어요."],
    ],
    qTitle: "자주 묻는 질문", qLead: "플레이어들이 아이템 필터에 대해 가장 많이 묻는 것.", openConsole: "콘솔 가이드 열기(영어)",
  },
};
