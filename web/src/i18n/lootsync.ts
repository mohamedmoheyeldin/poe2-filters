/**
 * /lootsync: the page about the site's main feature. The desktop app keeps any filter at
 * the strictness that fits the character, and the player presses reload once. Its words in every
 * language (the steps, the "any filter" list and the safety list come from i18n/auto-switch.ts).
 * Rich text uses rich.tsx markup. App names ("LootSync", "Switch automatically") and the
 * notification's text stay in English: that's what the app shows.
 *
 * Keep it honest: never "fully automatic" (the game loads a changed filter only after its reload
 * button, tested 2026-12-09) and never "the only tool".
 */
import type { Lang } from ".";

export interface AutoPageText {
  kicker: string; lead: string; getApp: string; pickFilter: string;
  doesTitle: string; does: [string, string][];
  trackTitle: string; trackLead: string;
  campaign: string; campaignNote: string; maps: string; mapsNote: string; reloadMark: string; trackNote: string;
  stepsLead: string;
  knowsTitle: string; knows: string[]; logCaption: string;
  changesTitle: string; changes: string[];
  reloadTitle: string; reload: string[];
  noticeTitle: string; noticeLead: string;
  rulesLead: string; rulesExtra: string[];
  faqTitle: string; faq: [string, string][];
  ctaTitle: string; ctaLead: string;
}

export const AUTO_PAGE: Record<Lang, AutoPageText> = {
  en: {
    kicker: "The main feature of PoE2 Filters",
    lead: "Pick the look, the sounds and your class. The strictness takes care of itself: the free desktop app keeps your filter up to date and changes it to the right strictness as your character goes from the campaign into maps. You press reload in the game when it tells you.",
    getApp: "Get the desktop app", pickFilter: "Pick a filter",
    doesTitle: "What it does",
    does: [
      ["Changes strictness for you", "Looser while you level, stricter once you reach maps. No more loading a new file every few acts, and no more playing maps with a leveling filter."],
      ["Keeps the filter up to date", "New item tiers and fixes arrive in the same file. Your filter never goes stale after a patch."],
      ["Works with any filter", "Every poe2filters.com look, NeverSink's filter, your own from the editor and filters players share. With a class picked or with Any class."],
    ],
    trackTitle: "One filter, the whole way",
    trackLead: "The same file in your game changes as your character moves on. These are the settings the app starts with; both strictnesses and the area level are yours to change.",
    campaign: "Campaign", campaignNote: "Area level 1 to 64", maps: "Maps", mapsNote: "Area level 65 and up", reloadMark: "One click on reload",
    trackNote: "Area level is the level of the zone you are in, not your character's level, so a low character carried into maps gets the maps filter too.",
    stepsLead: "Set it up once. After that the only thing you do is press reload when the app tells you.",
    knowsTitle: "How it knows your level",
    knows: [
      "Path of Exile 2 writes a plain text log while you play: `Client.txt`, in the game's `logs` folder. The game writes it by itself; nothing is added to the game to get it.",
      "Each time you enter an area, the game writes that area's level into the log. The app reads that line, and your character's class and level when you level up.",
      "Towns and hideouts are ignored, so a trip to your hideout never changes your filter.",
      "That's all it reads. It doesn't read the game's memory, your screen, your stash or your chat, and it sends none of the log anywhere.",
    ],
    logCaption: "What the game writes when you enter an area. The app reads the level and the area.",
    changesTitle: "How it changes the filter",
    changes: [
      "Your filter folder gets one file, named after your filter with Auto, such as **Frostbound Auto**. You select it in the game's options once.",
      "When the area level calls for another strictness, the app gets that version of your filter from poe2filters.com and writes it into the same file. The name in the game never changes.",
      "The look, the sounds and your own changes stay the same. Only how much the filter hides is different.",
    ],
    reloadTitle: "Why you press reload once",
    reload: [
      "The game reads a filter file when you select it, when you press the reload button next to it, and when you log in. It doesn't watch the file for changes. This was tested in the game: a changed file does nothing until one of those happens.",
      "The app could only do it for you by pressing keys or clicking in the game, and programs that send input to the game are against Grinding Gear Games' rules. So the app never does that. It sends you a notification, and you press the reload button in Options › Game › Item Filter. One click, a few times per character.",
    ],
    noticeTitle: "What you see",
    noticeLead: "A notification from the app when a new strictness is ready, and the settings behind it.",
    rulesLead: "The app is built to stay inside Grinding Gear Games' rules for third-party tools. It works the same way a filter download does: a file in your filter folder.",
    rulesExtra: [
      "It doesn't automate anything in the game: you load the filter yourself, with the game's own button.",
      "No account, no login and no game password are needed for it.",
    ],
    faqTitle: "Questions",
    faq: [
      ["Does it work if I don't pick a class?", "Yes. Any class filters change strictness the same way. Picking a class only adds that class's weapons and armor to poe2filters.com looks."],
      ["Does it work with my own filter?", "Yes, with filters made in the editor here and filters players share here: they keep their own rules and only the strictness moves. A filter uploaded as a finished file has one strictness, so it can't change."],
      ["Is it fully automatic?", "Almost. The app does the switching and the updating. Loading the new version in the game takes one click on reload from you, because the game doesn't reload filter files by itself."],
      ["Can I turn it off?", "Yes. It's off until you turn it on, and when it's off the log isn't read at all. Turning it off removes the files it wrote."],
      ["Does it work on PlayStation or Xbox?", "No. Console filters live on your Path of Exile account and can't be changed by an app on a PC. Pick one strictness on the [filters page](/filters) instead."],
      ["What if I don't want the app?", "Every filter can still be downloaded at one strictness, and you change it by hand when you want."],
    ],
    ctaTitle: "Set it up in two minutes",
    ctaLead: "Install the app, pick a filter with Auto strictness, and select it once in the game.",
  },
  pt: {
    kicker: "O principal recurso do PoE2 Filters",
    lead: "Escolha o visual, os sons e a sua classe. O rigor se resolve sozinho: o app gratuito para PC mantém seu filtro atualizado e troca para o rigor certo quando seu personagem sai da campanha e entra nos mapas. Você aperta recarregar no jogo quando ele avisar.",
    getApp: "Baixar o app para PC", pickFilter: "Escolher um filtro",
    doesTitle: "O que ele faz",
    does: [
      ["Troca o rigor por você", "Mais solto enquanto você sobe de nível, mais rigoroso quando chega aos mapas. Chega de carregar um arquivo novo a cada poucos atos ou de jogar mapas com filtro de campanha."],
      ["Mantém o filtro atualizado", "Novos tiers de itens e correções chegam no mesmo arquivo. Seu filtro não fica velho depois de um patch."],
      ["Funciona com qualquer filtro", "Todos os visuais do poe2filters.com, o filtro do NeverSink, os seus do editor e os que os jogadores compartilham. Com uma classe escolhida ou com Any class."],
    ],
    trackTitle: "Um filtro, o caminho todo",
    trackLead: "O mesmo arquivo no jogo muda conforme seu personagem avança. Estes são os ajustes iniciais do app; os dois rigores e o nível da área podem ser alterados.",
    campaign: "Campanha", campaignNote: "Nível de área 1 a 64", maps: "Mapas", mapsNote: "Nível de área 65 ou mais", reloadMark: "Um clique em recarregar",
    trackNote: "Nível de área é o nível da zona em que você está, não o do personagem. Um personagem de nível baixo levado aos mapas também recebe o filtro de mapas.",
    stepsLead: "Configure uma vez. Depois, tudo o que você faz é apertar recarregar quando o app avisar.",
    knowsTitle: "Como ele sabe o seu nível",
    knows: [
      "O Path of Exile 2 escreve um log em texto simples enquanto você joga: `Client.txt`, na pasta `logs` do jogo. O próprio jogo escreve; nada é adicionado ao jogo para isso.",
      "Cada vez que você entra em uma área, o jogo escreve o nível dela no log. O app lê essa linha, e a classe e o nível do seu personagem quando você sobe de nível.",
      "Cidades e refúgios são ignorados, então ir ao refúgio nunca muda o seu filtro.",
      "É só isso que ele lê. Não lê a memória do jogo, sua tela, seu baú nem seu chat, e não envia nada do log para lugar nenhum.",
    ],
    logCaption: "O que o jogo escreve quando você entra em uma área. O app lê o nível e a área.",
    changesTitle: "Como ele troca o filtro",
    changes: [
      "Sua pasta de filtros recebe um arquivo com o nome do seu filtro e Auto, como **Frostbound Auto**. Você o seleciona uma vez nas opções do jogo.",
      "Quando o nível da área pede outro rigor, o app busca essa versão do seu filtro no poe2filters.com e a escreve no mesmo arquivo. O nome no jogo nunca muda.",
      "O visual, os sons e as suas alterações continuam iguais. Só muda o quanto o filtro esconde.",
    ],
    reloadTitle: "Por que você aperta recarregar uma vez",
    reload: [
      "O jogo lê um arquivo de filtro quando você o seleciona, quando aperta o botão de recarregar ao lado dele e quando entra no jogo. Ele não acompanha mudanças no arquivo. Isso foi testado no jogo: um arquivo alterado não faz nada até uma dessas coisas acontecer.",
      "O app só poderia fazer isso por você apertando teclas ou clicando no jogo, e programas que enviam comandos ao jogo são contra as regras da Grinding Gear Games. Por isso o app nunca faz isso. Ele envia uma notificação e você aperta o botão de recarregar em Opções › Jogo › Filtro de itens. Um clique, poucas vezes por personagem.",
    ],
    noticeTitle: "O que você vê",
    noticeLead: "Uma notificação do app quando um novo rigor está pronto, e os ajustes por trás dela.",
    rulesLead: "O app foi feito para ficar dentro das regras da Grinding Gear Games para ferramentas de terceiros. Funciona como um download de filtro: um arquivo na sua pasta de filtros.",
    rulesExtra: [
      "Ele não automatiza nada no jogo: você mesmo carrega o filtro, com o botão do próprio jogo.",
      "Não precisa de conta, login nem senha do jogo.",
    ],
    faqTitle: "Perguntas",
    faq: [
      ["Funciona se eu não escolher uma classe?", "Sim. Filtros Any class trocam de rigor do mesmo jeito. Escolher uma classe só acrescenta as armas e armaduras dela aos visuais do poe2filters.com."],
      ["Funciona com o meu próprio filtro?", "Sim, com filtros feitos no editor daqui e filtros que os jogadores compartilham aqui: mantêm as próprias regras e só o rigor muda. Um filtro enviado como arquivo pronto tem um só rigor, então não pode mudar."],
      ["É totalmente automático?", "Quase. O app faz a troca e a atualização. Carregar a nova versão no jogo exige um clique seu em recarregar, porque o jogo não recarrega arquivos de filtro sozinho."],
      ["Posso desligar?", "Sim. Fica desligado até você ligar e, desligado, o log não é lido. Ao desligar, os arquivos que ele escreveu são removidos."],
      ["Funciona no PlayStation ou Xbox?", "Não. Filtros de console ficam na sua conta do Path of Exile e não podem ser alterados por um app no PC. Escolha um rigor na [página de filtros](/filters)."],
      ["E se eu não quiser o app?", "Todo filtro ainda pode ser baixado com um rigor, e você troca à mão quando quiser."],
    ],
    ctaTitle: "Configure em dois minutos",
    ctaLead: "Instale o app, escolha um filtro com rigor Auto e selecione-o uma vez no jogo.",
  },
  es: {
    kicker: "La función principal de PoE2 Filters",
    lead: "Elige el estilo, los sonidos y tu clase. El rigor se ocupa solo: la app gratuita de escritorio mantiene tu filtro al día y lo cambia al rigor adecuado cuando tu personaje pasa de la campaña a los mapas. Pulsas recargar en el juego cuando te avisa.",
    getApp: "Descargar la app de escritorio", pickFilter: "Elegir un filtro",
    doesTitle: "Qué hace",
    does: [
      ["Cambia el rigor por ti", "Más suave mientras subes de nivel, más estricto al llegar a los mapas. Se acabó cargar un archivo nuevo cada pocos actos o jugar mapas con un filtro de campaña."],
      ["Mantiene el filtro al día", "Los nuevos niveles de objetos y las correcciones llegan al mismo archivo. Tu filtro no se queda viejo tras un parche."],
      ["Funciona con cualquier filtro", "Todos los estilos de poe2filters.com, el filtro de NeverSink, los tuyos del editor y los que comparten los jugadores. Con una clase elegida o con Any class."],
    ],
    trackTitle: "Un filtro, todo el camino",
    trackLead: "El mismo archivo en tu juego cambia a medida que tu personaje avanza. Estos son los ajustes iniciales de la app; puedes cambiar los dos rigores y el nivel de área.",
    campaign: "Campaña", campaignNote: "Nivel de área 1 a 64", maps: "Mapas", mapsNote: "Nivel de área 65 o más", reloadMark: "Un clic en recargar",
    trackNote: "El nivel de área es el nivel de la zona en la que estás, no el de tu personaje. Un personaje de nivel bajo llevado a mapas también recibe el filtro de mapas.",
    stepsLead: "Configúralo una vez. Después solo tienes que pulsar recargar cuando la app te avise.",
    knowsTitle: "Cómo sabe tu nivel",
    knows: [
      "Path of Exile 2 escribe un registro de texto mientras juegas: `Client.txt`, en la carpeta `logs` del juego. Lo escribe el propio juego; no se añade nada al juego para obtenerlo.",
      "Cada vez que entras en un área, el juego escribe su nivel en el registro. La app lee esa línea, y la clase y el nivel de tu personaje cuando subes de nivel.",
      "Las ciudades y los refugios se ignoran, así que ir a tu refugio nunca cambia tu filtro.",
      "Eso es todo lo que lee. No lee la memoria del juego, tu pantalla, tu alijo ni tu chat, y no envía nada del registro a ningún sitio.",
    ],
    logCaption: "Lo que escribe el juego cuando entras en un área. La app lee el nivel y el área.",
    changesTitle: "Cómo cambia el filtro",
    changes: [
      "Tu carpeta de filtros recibe un archivo con el nombre de tu filtro y Auto, como **Frostbound Auto**. Lo seleccionas una vez en las opciones del juego.",
      "Cuando el nivel de área pide otro rigor, la app obtiene esa versión de tu filtro de poe2filters.com y la escribe en el mismo archivo. El nombre en el juego nunca cambia.",
      "El estilo, los sonidos y tus cambios siguen igual. Solo cambia cuánto oculta el filtro.",
    ],
    reloadTitle: "Por qué pulsas recargar una vez",
    reload: [
      "El juego lee un archivo de filtro cuando lo seleccionas, cuando pulsas el botón de recargar que tiene al lado y cuando inicias sesión. No vigila los cambios del archivo. Se probó en el juego: un archivo cambiado no hace nada hasta que ocurre una de esas cosas.",
      "La app solo podría hacerlo por ti pulsando teclas o haciendo clic en el juego, y los programas que envían acciones al juego van contra las reglas de Grinding Gear Games. Por eso la app nunca lo hace. Te envía una notificación y tú pulsas el botón de recargar en Opciones › Juego › Filtro de objetos. Un clic, unas pocas veces por personaje.",
    ],
    noticeTitle: "Lo que ves",
    noticeLead: "Una notificación de la app cuando un nuevo rigor está listo, y los ajustes que hay detrás.",
    rulesLead: "La app está hecha para mantenerse dentro de las reglas de Grinding Gear Games para herramientas de terceros. Funciona igual que descargar un filtro: un archivo en tu carpeta de filtros.",
    rulesExtra: [
      "No automatiza nada en el juego: tú cargas el filtro, con el botón del propio juego.",
      "No necesita cuenta, inicio de sesión ni contraseña del juego.",
    ],
    faqTitle: "Preguntas",
    faq: [
      ["¿Funciona si no elijo una clase?", "Sí. Los filtros Any class cambian de rigor igual. Elegir una clase solo añade sus armas y armaduras a los estilos de poe2filters.com."],
      ["¿Funciona con mi propio filtro?", "Sí, con los filtros hechos en el editor de aquí y los que comparten los jugadores aquí: mantienen sus reglas y solo cambia el rigor. Un filtro subido como archivo terminado tiene un solo rigor, así que no puede cambiar."],
      ["¿Es totalmente automático?", "Casi. La app hace el cambio y la actualización. Cargar la nueva versión en el juego requiere un clic tuyo en recargar, porque el juego no recarga los archivos de filtro por sí solo."],
      ["¿Puedo desactivarlo?", "Sí. Está desactivado hasta que lo activas y, desactivado, el registro no se lee. Al desactivarlo se borran los archivos que escribió."],
      ["¿Funciona en PlayStation o Xbox?", "No. Los filtros de consola están en tu cuenta de Path of Exile y una app de PC no puede cambiarlos. Elige un rigor en la [página de filtros](/filters)."],
      ["¿Y si no quiero la app?", "Todos los filtros se pueden descargar con un rigor, y lo cambias a mano cuando quieras."],
    ],
    ctaTitle: "Configúralo en dos minutos",
    ctaLead: "Instala la app, elige un filtro con rigor Auto y selecciónalo una vez en el juego.",
  },
  de: {
    kicker: "Die wichtigste Funktion von PoE2 Filters",
    lead: "Wähle Look, Sounds und deine Klasse. Um die Strenge kümmert sich die kostenlose Desktop-App: Sie hält deinen Filter aktuell und stellt ihn auf die passende Strenge um, sobald dein Charakter von der Kampagne in die Maps wechselt. Du klickst im Spiel auf Neu laden, wenn sie es dir sagt.",
    getApp: "Desktop-App holen", pickFilter: "Filter auswählen",
    doesTitle: "Was sie macht",
    does: [
      ["Ändert die Strenge für dich", "Lockerer beim Leveln, strenger in den Maps. Kein neues Laden einer Datei alle paar Akte mehr, und keine Maps mehr mit einem Level-Filter."],
      ["Hält den Filter aktuell", "Neue Item-Stufen und Korrekturen landen in derselben Datei. Dein Filter veraltet nach einem Patch nicht."],
      ["Funktioniert mit jedem Filter", "Jeder Look von poe2filters.com, NeverSinks Filter, deine eigenen aus dem Editor und Filter anderer Spieler. Mit gewählter Klasse oder mit Any class."],
    ],
    trackTitle: "Ein Filter für den ganzen Weg",
    trackLead: "Dieselbe Datei in deinem Spiel ändert sich mit deinem Charakter. Das sind die Starteinstellungen der App; beide Strengen und das Gebietslevel kannst du ändern.",
    campaign: "Kampagne", campaignNote: "Gebietslevel 1 bis 64", maps: "Maps", mapsNote: "Gebietslevel 65 und höher", reloadMark: "Ein Klick auf Neu laden",
    trackNote: "Das Gebietslevel ist das Level der Zone, in der du bist, nicht das deines Charakters. Ein niedriger Charakter, der in Maps mitgenommen wird, bekommt also auch den Maps-Filter.",
    stepsLead: "Einmal einrichten. Danach klickst du nur noch auf Neu laden, wenn die App es dir sagt.",
    knowsTitle: "Woher sie dein Level kennt",
    knows: [
      "Path of Exile 2 schreibt beim Spielen ein einfaches Textprotokoll: `Client.txt` im Ordner `logs` des Spiels. Das Spiel schreibt es selbst; dafür wird nichts ins Spiel eingefügt.",
      "Jedes Mal, wenn du ein Gebiet betrittst, schreibt das Spiel dessen Level ins Protokoll. Die App liest diese Zeile sowie Klasse und Level deines Charakters, wenn du aufsteigst.",
      "Städte und Verstecke werden ignoriert, ein Abstecher ins Versteck ändert deinen Filter also nie.",
      "Mehr liest sie nicht. Sie liest weder den Speicher des Spiels noch deinen Bildschirm, deine Truhe oder deinen Chat und sendet nichts aus dem Protokoll irgendwohin.",
    ],
    logCaption: "Was das Spiel schreibt, wenn du ein Gebiet betrittst. Die App liest das Level und das Gebiet.",
    changesTitle: "Wie sie den Filter ändert",
    changes: [
      "In deinem Filterordner liegt eine Datei, benannt nach deinem Filter mit Auto, zum Beispiel **Frostbound Auto**. Du wählst sie einmal in den Spieloptionen aus.",
      "Wenn das Gebietslevel eine andere Strenge verlangt, holt die App diese Version deines Filters von poe2filters.com und schreibt sie in dieselbe Datei. Der Name im Spiel ändert sich nie.",
      "Look, Sounds und deine eigenen Änderungen bleiben gleich. Nur wie viel der Filter ausblendet, ist anders.",
    ],
    reloadTitle: "Warum du einmal auf Neu laden klickst",
    reload: [
      "Das Spiel liest eine Filterdatei, wenn du sie auswählst, wenn du auf den Neu-laden-Knopf daneben klickst und wenn du dich einloggst. Es beobachtet die Datei nicht. Das wurde im Spiel getestet: Eine geänderte Datei bewirkt nichts, bis eines davon passiert.",
      "Die App könnte das nur für dich tun, indem sie im Spiel Tasten drückt oder klickt, und Programme, die Eingaben an das Spiel senden, verstoßen gegen die Regeln von Grinding Gear Games. Deshalb macht die App das nie. Sie schickt dir eine Benachrichtigung, und du klickst auf Neu laden unter Optionen › Spiel › Gegenstandsfilter. Ein Klick, ein paar Mal pro Charakter.", // us-english-ok (German)
    ],
    noticeTitle: "Was du siehst",
    noticeLead: "Eine Benachrichtigung der App, wenn eine neue Strenge bereit ist, und die Einstellungen dahinter.",
    rulesLead: "Die App ist so gebaut, dass sie innerhalb der Regeln von Grinding Gear Games für Drittanbieter-Tools bleibt. Sie funktioniert wie ein Filter-Download: eine Datei in deinem Filterordner.",
    rulesExtra: [
      "Sie automatisiert nichts im Spiel: Du lädst den Filter selbst, mit dem Knopf des Spiels.",
      "Dafür sind kein Konto, kein Login und kein Spielpasswort nötig.",
    ],
    faqTitle: "Fragen",
    faq: [
      ["Funktioniert es, wenn ich keine Klasse wähle?", "Ja. Any-class-Filter ändern die Strenge genauso. Eine Klasse zu wählen, ergänzt bei poe2filters.com-Looks nur deren Waffen und Rüstungen."],
      ["Funktioniert es mit meinem eigenen Filter?", "Ja, mit Filtern aus dem Editor hier und mit Filtern, die Spieler hier teilen: Sie behalten ihre Regeln, nur die Strenge ändert sich. Ein als fertige Datei hochgeladener Filter hat nur eine Strenge und kann sich nicht ändern."],
      ["Ist es vollautomatisch?", "Fast. Die App übernimmt das Wechseln und Aktualisieren. Die neue Version im Spiel zu laden, kostet dich einen Klick auf Neu laden, weil das Spiel Filterdateien nicht von selbst neu lädt."],
      ["Kann ich es ausschalten?", "Ja. Es ist aus, bis du es einschaltest, und solange es aus ist, wird das Protokoll gar nicht gelesen. Beim Ausschalten werden die geschriebenen Dateien entfernt."],
      ["Funktioniert es auf PlayStation oder Xbox?", "Nein. Konsolenfilter liegen in deinem Path-of-Exile-Konto und können von einer PC-App nicht geändert werden. Wähle stattdessen eine Strenge auf der [Filterseite](/filters)."],
      ["Und wenn ich die App nicht will?", "Jeder Filter lässt sich weiterhin mit einer Strenge herunterladen, und du wechselst von Hand, wann du willst."],
    ],
    ctaTitle: "In zwei Minuten eingerichtet",
    ctaLead: "App installieren, einen Filter mit Auto-Strenge wählen und ihn einmal im Spiel auswählen.",
  },
  ru: {
    kicker: "Главная функция PoE2 Filters",
    lead: "Выберите вид, звуки и свой класс. Строгость настроится сама: бесплатное приложение обновляет фильтр и переключает его на подходящую строгость, когда персонаж переходит из кампании в карты. Вы нажимаете «перезагрузить» в игре, когда оно сообщит.",
    getApp: "Скачать приложение", pickFilter: "Выбрать фильтр",
    doesTitle: "Что оно делает",
    does: [
      ["Меняет строгость за вас", "Мягче во время прокачки, строже на картах. Больше не нужно загружать новый файл каждые несколько актов или играть на картах с фильтром для прокачки."],
      ["Обновляет фильтр", "Новые уровни предметов и исправления приходят в тот же файл. Фильтр не устаревает после патча."],
      ["Работает с любым фильтром", "Все виды poe2filters.com, фильтр NeverSink, ваши фильтры из редактора и фильтры других игроков. С выбранным классом или с Any class."],
    ],
    trackTitle: "Один фильтр на весь путь",
    trackLead: "Один и тот же файл в игре меняется по мере продвижения персонажа. Это начальные настройки приложения; обе строгости и уровень области можно изменить.",
    campaign: "Кампания", campaignNote: "Уровень области 1–64", maps: "Карты", mapsNote: "Уровень области 65 и выше", reloadMark: "Один клик на перезагрузку",
    trackNote: "Уровень области — это уровень зоны, в которой вы находитесь, а не уровень персонажа. Персонаж низкого уровня, которого взяли на карты, тоже получит фильтр для карт.",
    stepsLead: "Настройте один раз. После этого вы только нажимаете «перезагрузить», когда приложение сообщит.",
    knowsTitle: "Откуда оно знает ваш уровень",
    knows: [
      "Path of Exile 2 пишет обычный текстовый журнал, пока вы играете: `Client.txt` в папке `logs` игры. Игра пишет его сама; в игру для этого ничего не добавляется.",
      "Каждый раз, когда вы входите в область, игра записывает её уровень в журнал. Приложение читает эту строку, а также класс и уровень персонажа при повышении уровня.",
      "Города и убежища не учитываются, так что поход в убежище никогда не меняет фильтр.",
      "Больше оно ничего не читает: ни память игры, ни экран, ни тайник, ни чат, и никуда не отправляет содержимое журнала.",
    ],
    logCaption: "Что игра пишет, когда вы входите в область. Приложение читает уровень и область.",
    changesTitle: "Как оно меняет фильтр",
    changes: [
      "В папке фильтров появляется один файл с названием вашего фильтра и словом Auto, например **Frostbound Auto**. Вы один раз выбираете его в настройках игры.",
      "Когда уровень области требует другой строгости, приложение получает эту версию фильтра с poe2filters.com и записывает её в тот же файл. Название в игре не меняется.",
      "Вид, звуки и ваши изменения остаются прежними. Меняется только то, сколько фильтр скрывает.",
    ],
    reloadTitle: "Почему нужно один раз нажать «перезагрузить»",
    reload: [
      "Игра читает файл фильтра, когда вы его выбираете, когда нажимаете кнопку перезагрузки рядом с ним и когда входите в игру. За изменениями файла она не следит. Это проверено в игре: изменённый файл ничего не делает, пока не произойдёт одно из этих действий.",
      "Приложение могло бы сделать это за вас, только нажимая клавиши или кликая в игре, а программы, отправляющие ввод в игру, запрещены правилами Grinding Gear Games. Поэтому приложение никогда этого не делает. Оно присылает уведомление, а вы нажимаете кнопку перезагрузки в Настройки › Игра › Фильтр предметов. Один клик, несколько раз за персонажа.",
    ],
    noticeTitle: "Что вы видите",
    noticeLead: "Уведомление от приложения, когда новая строгость готова, и настройки, которые за ним стоят.",
    rulesLead: "Приложение сделано так, чтобы оставаться в рамках правил Grinding Gear Games для сторонних программ. Оно работает так же, как скачивание фильтра: файл в вашей папке фильтров.",
    rulesExtra: [
      "Оно ничего не автоматизирует в игре: вы сами загружаете фильтр кнопкой самой игры.",
      "Для этого не нужны ни аккаунт, ни вход, ни пароль от игры.",
    ],
    faqTitle: "Вопросы",
    faq: [
      ["Работает ли это, если не выбирать класс?", "Да. Фильтры Any class меняют строгость точно так же. Выбор класса лишь добавляет его оружие и броню в виды poe2filters.com."],
      ["Работает ли это с моим собственным фильтром?", "Да, с фильтрами из здешнего редактора и фильтрами, которыми делятся игроки: они сохраняют свои правила, меняется только строгость. У фильтра, загруженного готовым файлом, одна строгость, поэтому он меняться не может."],
      ["Это полностью автоматически?", "Почти. Приложение переключает и обновляет фильтр. Чтобы загрузить новую версию в игре, нужен один ваш клик на перезагрузку, потому что игра сама не перезагружает файлы фильтров."],
      ["Можно ли это выключить?", "Да. Функция выключена, пока вы её не включите, и в выключенном состоянии журнал не читается. При выключении записанные ею файлы удаляются."],
      ["Работает ли это на PlayStation или Xbox?", "Нет. Консольные фильтры хранятся в аккаунте Path of Exile, и приложение на ПК не может их менять. Выберите одну строгость на [странице фильтров](/filters)."],
      ["А если я не хочу приложение?", "Любой фильтр по-прежнему можно скачать с одной строгостью и менять вручную, когда захотите."],
    ],
    ctaTitle: "Настройка за две минуты",
    ctaLead: "Установите приложение, выберите фильтр со строгостью Auto и один раз выберите его в игре.",
  },
  ko: {
    kicker: "PoE2 Filters의 핵심 기능",
    lead: "룩과 소리, 직업만 고르세요. 엄격도는 알아서 맞춰집니다. 무료 데스크톱 앱이 필터를 최신으로 유지하고, 캐릭터가 캠페인에서 지도로 넘어가면 알맞은 엄격도로 바꿔 줍니다. 앱이 알려 줄 때 게임에서 새로고침만 누르면 됩니다.",
    getApp: "데스크톱 앱 받기", pickFilter: "필터 고르기",
    doesTitle: "하는 일",
    does: [
      ["엄격도를 대신 바꿔 줍니다", "레벨업 중에는 느슨하게, 지도에 도달하면 더 엄격하게. 몇 막마다 새 파일을 불러오거나 레벨업용 필터로 지도를 도는 일이 없어집니다."],
      ["필터를 최신으로 유지합니다", "새 아이템 등급과 수정 사항이 같은 파일에 반영됩니다. 패치 후에도 필터가 낡지 않습니다."],
      ["어떤 필터에나 작동합니다", "poe2filters.com의 모든 룩, NeverSink의 필터, 편집기로 만든 내 필터, 다른 플레이어가 공유한 필터까지. 직업을 골랐든 Any class든 됩니다."],
    ],
    trackTitle: "필터 하나로 끝까지",
    trackLead: "게임 속 같은 파일이 캐릭터의 진행에 따라 바뀝니다. 아래는 앱의 기본 설정이며, 두 엄격도와 지역 레벨은 바꿀 수 있습니다.",
    campaign: "캠페인", campaignNote: "지역 레벨 1~64", maps: "지도", mapsNote: "지역 레벨 65 이상", reloadMark: "새로고침 한 번",
    trackNote: "지역 레벨은 캐릭터 레벨이 아니라 지금 있는 지역의 레벨입니다. 낮은 레벨 캐릭터가 지도에 따라가도 지도용 필터가 적용됩니다.",
    stepsLead: "한 번만 설정하세요. 그다음에는 앱이 알려 줄 때 새로고침만 누르면 됩니다.",
    knowsTitle: "레벨을 어떻게 아나요",
    knows: [
      "Path of Exile 2는 플레이하는 동안 일반 텍스트 로그를 씁니다. 게임의 `logs` 폴더에 있는 `Client.txt`입니다. 게임이 스스로 쓰는 파일이며, 이를 위해 게임에 추가되는 것은 없습니다.",
      "지역에 들어갈 때마다 게임이 그 지역의 레벨을 로그에 씁니다. 앱은 그 줄과, 레벨이 오를 때 캐릭터의 직업과 레벨을 읽습니다.",
      "마을과 은신처는 무시하므로 은신처에 다녀와도 필터가 바뀌지 않습니다.",
      "읽는 것은 그것뿐입니다. 게임 메모리, 화면, 보관함, 채팅을 읽지 않으며 로그 내용을 어디로도 보내지 않습니다.",
    ],
    logCaption: "지역에 들어갈 때 게임이 쓰는 내용입니다. 앱은 레벨과 지역을 읽습니다.",
    changesTitle: "필터를 어떻게 바꾸나요",
    changes: [
      "필터 폴더에 필터 이름에 Auto가 붙은 파일 하나가 생깁니다. 예: **Frostbound Auto**. 게임 옵션에서 한 번만 선택하면 됩니다.",
      "지역 레벨에 다른 엄격도가 맞으면 앱이 poe2filters.com에서 해당 버전을 받아 같은 파일에 씁니다. 게임에서 보이는 이름은 바뀌지 않습니다.",
      "룩과 소리, 직접 바꾼 내용은 그대로입니다. 필터가 숨기는 양만 달라집니다.",
    ],
    reloadTitle: "왜 새로고침을 한 번 눌러야 하나요",
    reload: [
      "게임은 필터를 선택할 때, 옆의 새로고침 버튼을 누를 때, 로그인할 때 필터 파일을 읽습니다. 파일이 바뀌는지 지켜보지는 않습니다. 게임에서 직접 확인했습니다. 바뀐 파일은 이 중 하나가 일어나기 전까지 아무 효과가 없습니다.",
      "앱이 대신 하려면 게임에서 키를 누르거나 클릭해야 하는데, 게임에 입력을 보내는 프로그램은 Grinding Gear Games의 규정에 어긋납니다. 그래서 앱은 절대 그렇게 하지 않습니다. 앱이 알림을 보내면 옵션 › 게임 › 아이템 필터에서 새로고침 버튼을 누르세요. 캐릭터당 몇 번, 클릭 한 번이면 됩니다.",
    ],
    noticeTitle: "이렇게 보입니다",
    noticeLead: "새 엄격도가 준비되면 앱이 보내는 알림과 그 뒤의 설정입니다.",
    rulesLead: "이 앱은 서드파티 도구에 대한 Grinding Gear Games의 규정 안에서 작동하도록 만들어졌습니다. 필터 다운로드와 같은 방식, 즉 필터 폴더의 파일 하나로 작동합니다.",
    rulesExtra: [
      "게임 안에서 아무것도 자동화하지 않습니다. 필터는 게임의 버튼으로 직접 불러옵니다.",
      "계정, 로그인, 게임 비밀번호가 필요 없습니다.",
    ],
    faqTitle: "자주 묻는 질문",
    faq: [
      ["직업을 고르지 않아도 작동하나요?", "네. Any class 필터도 똑같이 엄격도가 바뀝니다. 직업을 고르면 poe2filters.com 룩에 그 직업의 무기와 방어구가 더해질 뿐입니다."],
      ["내가 만든 필터에도 작동하나요?", "네. 이곳 편집기로 만든 필터와 플레이어가 공유한 필터에 작동합니다. 규칙은 그대로이고 엄격도만 바뀝니다. 완성된 파일로 올린 필터는 엄격도가 하나뿐이라 바뀔 수 없습니다."],
      ["완전 자동인가요?", "거의 그렇습니다. 교체와 업데이트는 앱이 합니다. 게임이 필터 파일을 스스로 다시 읽지 않기 때문에, 새 버전을 불러오려면 새로고침을 한 번 눌러야 합니다."],
      ["끌 수 있나요?", "네. 직접 켜기 전에는 꺼져 있고, 꺼져 있으면 로그를 전혀 읽지 않습니다. 끄면 앱이 쓴 파일도 지워집니다."],
      ["PlayStation이나 Xbox에서도 되나요?", "아니요. 콘솔 필터는 Path of Exile 계정에 저장되어 PC 앱으로 바꿀 수 없습니다. 대신 [필터 페이지](/filters)에서 엄격도를 하나 고르세요."],
      ["앱을 쓰고 싶지 않다면요?", "모든 필터는 여전히 한 가지 엄격도로 내려받을 수 있고, 원할 때 직접 바꾸면 됩니다."],
    ],
    ctaTitle: "2분이면 설정 끝",
    ctaLead: "앱을 설치하고, Auto 엄격도로 필터를 고른 뒤, 게임에서 한 번 선택하세요.",
  },
};
