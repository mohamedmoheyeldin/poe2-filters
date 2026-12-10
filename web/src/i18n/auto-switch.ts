/**
 * "LootSync" (the desktop app switches the filter's strictness as the player moves from
 * the campaign into maps): its words in every language, for the home page and /desktop
 * (components/poe2/auto-switch.tsx). Rich text uses rich.tsx markup. App names stay in English.
 *
 * Keep it honest: the game loads a changed filter only after its reload button (tested 2026-12-09),
 * so the app switches for you and you click reload once. Never "fully automatic", and never "the
 * only tool": Exile Advisor also picks NeverSink's strictness by level.
 */
import type { Lang } from ".";

export interface AutoSwitchText {
  kicker: string; title: string; lead: string;
  stepsTitle: string; steps: [string, string][];
  anyTitle: string; any: string[];
  safeTitle: string; safe: string[];
  whyClick: string; needs: string; get: string; more: string; shotAlt: string;
}

export const AUTO_SWITCH: Record<Lang, AutoSwitchText> = {
  en: {
    kicker: "LootSync", title: "A filter that keeps up with your character",
    lead: "Most filter sites give you a file and leave the switching to you. Here, you pick any filter once, and the free desktop app makes it stricter by itself as you move from the campaign into maps, with your class's weapons and armor on poe2filters.com looks. You click reload in game when it tells you, and that's all.",
    stepsTitle: "How it works",
    steps: [
      ["Install the app", "The free PoE2 Filter app for Windows, Mac or Linux."],
      ["Pick a filter", "In the app, at the top of the Filters page: choose **LootSync (Auto)** and pick a filter. Strictness and class set themselves; **Manual** opens every setting."],
      ["Select it once in game", "Options › Game › Item Filter › **Frostbound Auto** (your filter's name, with Auto). You never pick a filter again."],
      ["Play", "Reach maps, or level a new class, and the app writes the right version into that same file. A notification tells you when: one click on the reload button next to the filter loads it."],
    ],
    anyTitle: "Works with any filter",
    any: [
      "Every poe2filters.com look, such as Frostbound or Emberforge, with your class's weapons and armor.",
      "NeverSink's own filter, in any of his color styles.",
      "Your own filters from the editor, and filters players share here: they keep their own rules, only the strictness moves.",
      "Prefer to switch yourself? Choose **Manual**, then **Only tell me**, and you get a notification with the filter ready to pick.",
    ],
    safeTitle: "Safe, and within GGG's rules",
    safe: [
      "It only reads the log file the game writes by itself (`Client.txt`): the area level of each area you enter, and your class and level.",
      "It never presses keys, clicks or types anything in the game, never reads game memory and never changes game files.",
      "It writes only its own filter file into your filter folder, like any filter download.",
      "Off until you turn it on. While it's off, the log isn't read at all.",
    ],
    whyClick: "Why one click? The game loads a changed filter only when you press its reload button (or at your next login). Pressing it for you would mean sending input to the game, which the app never does.",
    needs: "Needs the desktop app on a PC (Windows, Mac or Linux). On PlayStation or Xbox, filters can't switch by themselves.",
    get: "Get the app", more: "See how it works", shotAlt: "LootSync at the top of the app's Filters page: Off, LootSync (Auto) (chosen) and Manual, with Frostbound picked and the class read from the game.",
  },
  pt: {
    kicker: "LootSync", title: "Um filtro que acompanha o seu personagem",
    lead: "A maioria dos sites de filtros te dá um arquivo e deixa a troca com você. Aqui você escolhe qualquer filtro uma vez, e o app gratuito para PC deixa ele mais rigoroso sozinho quando você sai da campanha e entra nos mapas, com as armas e armaduras da sua classe nos visuais do poe2filters.com. Você só clica em recarregar no jogo quando ele avisar.",
    stepsTitle: "Como funciona",
    steps: [
      ["Instale o app", "O app gratuito PoE2 Filter para Windows, Mac ou Linux."],
      ["Escolha um filtro", "No app, no topo da página Filters: escolha **LootSync (Auto)** e um filtro. O rigor e a classe se ajustam sozinhos; **Manual** abre todos os ajustes."],
      ["Selecione uma vez no jogo", "Opções › Jogo › Filtro de itens › **Frostbound Auto** (o nome do seu filtro, com Auto). Você nunca mais escolhe um filtro."],
      ["Jogue", "Chegou aos mapas ou subiu uma nova classe? O app escreve a versão certa nesse mesmo arquivo. Uma notificação avisa: um clique no botão de recarregar ao lado do filtro e pronto."],
    ],
    anyTitle: "Funciona com qualquer filtro",
    any: [
      "Todos os visuais do poe2filters.com, como Frostbound ou Emberforge, com as armas e armaduras da sua classe.",
      "O próprio filtro do NeverSink, em qualquer estilo de cores dele.",
      "Seus filtros do editor e os filtros que os jogadores compartilham aqui: mantêm as próprias regras, só o rigor muda.",
      "Prefere trocar você mesmo? Escolha **Manual**, depois **Only tell me**, e receba uma notificação com o filtro pronto.",
    ],
    safeTitle: "Seguro e dentro das regras da GGG",
    safe: [
      "Ele só lê o arquivo de log que o próprio jogo escreve (`Client.txt`): o nível de cada área em que você entra, sua classe e seu nível.",
      "Nunca aperta teclas, clica ou digita nada no jogo, nunca lê a memória do jogo e nunca altera arquivos do jogo.",
      "Só escreve o próprio arquivo de filtro na sua pasta de filtros, como qualquer download de filtro.",
      "Desligado até você ligar. Desligado, o log não é lido.",
    ],
    whyClick: "Por que um clique? O jogo só carrega um filtro alterado quando você aperta o botão de recarregar (ou no próximo login). Apertar por você seria enviar comandos ao jogo, e o app nunca faz isso.",
    needs: "Precisa do app no PC (Windows, Mac ou Linux). No PlayStation ou Xbox os filtros não trocam sozinhos.",
    get: "Baixar o app", more: "Veja como funciona", shotAlt: "LootSync no topo da página Filters do app: Off, LootSync (Auto) (escolhido) e Manual, com Frostbound selecionado e a classe lida do jogo.",
  },
  es: {
    kicker: "LootSync", title: "Un filtro que sigue el ritmo de tu personaje",
    lead: "La mayoría de los sitios de filtros te dan un archivo y te dejan el cambio a ti. Aquí eliges cualquier filtro una vez, y la app gratuita de escritorio lo vuelve más estricto sola cuando pasas de la campaña a los mapas, con las armas y armaduras de tu clase en los estilos de poe2filters.com. Solo haces clic en recargar en el juego cuando te avisa.",
    stepsTitle: "Cómo funciona",
    steps: [
      ["Instala la app", "La app gratuita PoE2 Filter para Windows, Mac o Linux."],
      ["Elige un filtro", "En la app, arriba en la página Filters: elige **LootSync (Auto)** y un filtro. La rigurosidad y la clase se ajustan solas; **Manual** abre todos los ajustes."],
      ["Selecciónalo una vez en el juego", "Opciones › Juego › Filtro de objetos › **Frostbound Auto** (el nombre de tu filtro, con Auto). No vuelves a elegir filtro."],
      ["Juega", "Al llegar a los mapas o subir otra clase, la app escribe la versión correcta en ese mismo archivo. Una notificación te avisa: un clic en el botón de recargar junto al filtro y listo."],
    ],
    anyTitle: "Funciona con cualquier filtro",
    any: [
      "Todos los estilos de poe2filters.com, como Frostbound o Emberforge, con las armas y armaduras de tu clase.",
      "El filtro propio de NeverSink, en cualquiera de sus estilos de color.",
      "Tus filtros del editor y los que comparten los jugadores aquí: mantienen sus reglas, solo cambia la rigurosidad.",
      "¿Prefieres cambiarlo tú? Elige **Manual**, luego **Only tell me**, y recibe una notificación con el filtro listo.",
    ],
    safeTitle: "Seguro y dentro de las reglas de GGG",
    safe: [
      "Solo lee el archivo de registro que escribe el propio juego (`Client.txt`): el nivel de cada zona en la que entras, tu clase y tu nivel.",
      "Nunca pulsa teclas, hace clic ni escribe nada en el juego, nunca lee la memoria del juego y nunca cambia archivos del juego.",
      "Solo escribe su propio archivo de filtro en tu carpeta de filtros, como cualquier descarga de filtro.",
      "Apagado hasta que lo enciendes. Apagado, el registro no se lee.",
    ],
    whyClick: "¿Por qué un clic? El juego solo carga un filtro cambiado cuando pulsas su botón de recargar (o al iniciar sesión). Pulsarlo por ti sería enviar acciones al juego, y la app nunca lo hace.",
    needs: "Necesita la app en un PC (Windows, Mac o Linux). En PlayStation o Xbox los filtros no cambian solos.",
    get: "Descargar la app", more: "Ver cómo funciona", shotAlt: "LootSync arriba en la página Filters de la app: Off, LootSync (Auto) (elegido) y Manual, con Frostbound seleccionado y la clase leída del juego.",
  },
  de: {
    kicker: "LootSync", title: "Ein Filter, der mit deinem Charakter mitwächst",
    lead: "Die meisten Filterseiten geben dir eine Datei und überlassen dir das Wechseln. Hier wählst du einmal einen beliebigen Filter, und die kostenlose Desktop-App macht ihn von selbst strenger, sobald du von der Kampagne in die Maps wechselst, mit den Waffen und Rüstungen deiner Klasse bei poe2filters.com-Looks. Du klickst nur im Spiel auf Neu laden, wenn sie es dir sagt.",
    stepsTitle: "So funktioniert es",
    steps: [
      ["App installieren", "Die kostenlose PoE2-Filter-App für Windows, Mac oder Linux."],
      ["Filter wählen", "In der App, oben auf der Seite Filters: **LootSync (Auto)** wählen und einen Filter aussuchen. Strenge und Klasse stellen sich selbst ein; **Manual** öffnet alle Einstellungen."],
      ["Einmal im Spiel auswählen", "Optionen › Spiel › Gegenstandsfilter › **Frostbound Auto** (der Name deines Filters mit Auto). Danach wählst du nie wieder einen Filter."],
      ["Spielen", "Erreichst du die Maps oder levelst eine neue Klasse, schreibt die App die passende Version in dieselbe Datei. Eine Benachrichtigung sagt Bescheid: ein Klick auf den Neu-laden-Knopf neben dem Filter, fertig."],
    ],
    anyTitle: "Funktioniert mit jedem Filter",
    any: [
      "Jeder poe2filters.com-Look, etwa Frostbound oder Emberforge, mit den Waffen und Rüstungen deiner Klasse.",
      "NeverSinks eigener Filter, in jedem seiner Farbstile.",
      "Deine eigenen Filter aus dem Editor und Filter, die Spieler hier teilen: Ihre Regeln bleiben, nur die Strenge ändert sich.",
      "Lieber selbst wechseln? Wähle **Manual**, dann **Only tell me**, und erhalte eine Benachrichtigung mit dem fertigen Filter.",
    ],
    safeTitle: "Sicher und im Rahmen der GGG-Regeln",
    safe: [
      "Sie liest nur die Logdatei, die das Spiel selbst schreibt (`Client.txt`): die Gebietsstufe jedes Gebiets, das du betrittst, sowie Klasse und Stufe.",
      "Sie drückt nie Tasten, klickt oder tippt nichts im Spiel, liest nie den Spielspeicher und ändert keine Spieldateien.",
      "Sie schreibt nur ihre eigene Filterdatei in deinen Filterordner, wie jeder Filter-Download.",
      "Aus, bis du es einschaltest. Ausgeschaltet wird das Log gar nicht gelesen.",
    ],
    whyClick: "Warum ein Klick? Das Spiel lädt einen geänderten Filter nur über seinen Neu-laden-Knopf (oder beim nächsten Login). Ihn für dich zu drücken, hieße Eingaben an das Spiel zu senden, und das macht die App nie.",
    needs: "Braucht die Desktop-App auf einem PC (Windows, Mac oder Linux). Auf PlayStation oder Xbox wechseln Filter nicht von selbst.",
    get: "App holen", more: "So funktioniert es", shotAlt: "LootSync oben auf der Seite Filters der App: Off, LootSync (Auto) (gewählt) und Manual, mit Frostbound und der aus dem Spiel gelesenen Klasse.",
  },
  ru: {
    kicker: "LootSync", title: "Фильтр, который растёт вместе с персонажем",
    lead: "Большинство сайтов с фильтрами дают файл и оставляют переключение вам. Здесь вы один раз выбираете любой фильтр, а бесплатное приложение само делает его строже, когда вы переходите из кампании в карты, с оружием и бронёй вашего класса в стилях poe2filters.com. Вам остаётся только нажать «перезагрузить» в игре, когда оно скажет.",
    stepsTitle: "Как это работает",
    steps: [
      ["Установите приложение", "Бесплатное приложение PoE2 Filter для Windows, Mac или Linux."],
      ["Выберите фильтр", "В приложении, вверху страницы Filters: выберите **LootSync (Auto)** и фильтр. Строгость и класс настроятся сами; **Manual** открывает все настройки."],
      ["Один раз выберите его в игре", "Настройки › Игра › Фильтр предметов › **Frostbound Auto** (название вашего фильтра и Auto). Больше выбирать фильтр не нужно."],
      ["Играйте", "Дошли до карт или качаете новый класс? Приложение запишет нужную версию в тот же файл. Уведомление подскажет: один клик по кнопке перезагрузки рядом с фильтром, и готово."],
    ],
    anyTitle: "Работает с любым фильтром",
    any: [
      "Все стили poe2filters.com, например Frostbound или Emberforge, с оружием и бронёй вашего класса.",
      "Собственный фильтр NeverSink в любом из его цветовых стилей.",
      "Ваши фильтры из редактора и фильтры, которыми делятся игроки: их правила остаются, меняется только строгость.",
      "Хотите переключать сами? Выберите **Manual**, затем **Only tell me**, и получайте уведомление с готовым фильтром.",
    ],
    safeTitle: "Безопасно и по правилам GGG",
    safe: [
      "Приложение читает только лог, который игра пишет сама (`Client.txt`): уровень каждой локации, ваш класс и уровень.",
      "Оно никогда не нажимает клавиши, не кликает и ничего не печатает в игре, не читает память игры и не меняет её файлы.",
      "Оно пишет только свой файл фильтра в папку фильтров, как любая загрузка фильтра.",
      "Выключено, пока вы не включите. В выключенном состоянии лог не читается.",
    ],
    whyClick: "Почему один клик? Игра загружает изменённый фильтр только по кнопке перезагрузки (или при следующем входе). Нажать её за вас значило бы отправлять ввод в игру, а приложение этого никогда не делает.",
    needs: "Нужно приложение на ПК (Windows, Mac или Linux). На PlayStation и Xbox фильтры сами не переключаются.",
    get: "Скачать приложение", more: "Как это работает", shotAlt: "LootSync вверху страницы Filters в приложении: Off, LootSync (Auto) (выбрано) и Manual, выбран Frostbound, класс прочитан из игры.",
  },
  ko: {
    kicker: "LootSync", title: "캐릭터와 함께 성장하는 필터",
    lead: "대부분의 필터 사이트는 파일만 주고 교체는 직접 하게 합니다. 여기서는 원하는 필터를 한 번만 고르면, 무료 데스크톱 앱이 캠페인에서 지도로 넘어갈 때 알아서 더 엄격한 버전으로 바꿔 줍니다. poe2filters.com 룩에는 직업의 무기와 방어구도 반영됩니다. 앱이 알려 줄 때 게임에서 새로고침만 누르면 됩니다.",
    stepsTitle: "작동 방식",
    steps: [
      ["앱 설치", "Windows, Mac, Linux용 무료 PoE2 Filter 앱."],
      ["필터 선택", "앱의 Filters 페이지 맨 위에서 **LootSync (Auto)**를 고르고 필터를 선택합니다. 엄격도와 클래스는 알아서 맞춰지고, **Manual**에서는 모든 설정을 직접 정할 수 있습니다."],
      ["게임에서 한 번만 선택", "옵션 › 게임 › 아이템 필터 › **Frostbound Auto** (필터 이름 뒤에 Auto). 이후로는 필터를 다시 고를 필요가 없습니다."],
      ["플레이", "지도에 들어가거나 새 직업을 키우면 앱이 같은 파일에 맞는 버전을 씁니다. 알림이 오면 필터 옆 새로고침 버튼을 한 번 누르면 끝."],
    ],
    anyTitle: "어떤 필터든 작동",
    any: [
      "Frostbound, Emberforge 같은 모든 poe2filters.com 룩, 직업의 무기와 방어구 포함.",
      "NeverSink의 필터, 모든 색상 스타일.",
      "에디터로 만든 내 필터와 플레이어들이 공유한 필터: 각자의 규칙은 그대로, 엄격도만 바뀝니다.",
      "직접 바꾸고 싶다면 **Manual**에서 **Only tell me**를 선택해 준비된 필터를 알림으로 받으세요.",
    ],
    safeTitle: "안전하며 GGG 규칙 준수",
    safe: [
      "게임이 직접 쓰는 로그 파일(`Client.txt`)만 읽습니다: 들어간 지역의 레벨, 직업과 레벨.",
      "게임에서 키를 누르거나 클릭하거나 입력하지 않고, 게임 메모리를 읽거나 게임 파일을 바꾸지 않습니다.",
      "일반 필터 다운로드처럼 필터 폴더에 자신의 필터 파일만 씁니다.",
      "직접 켜기 전까지 꺼져 있습니다. 꺼져 있으면 로그를 전혀 읽지 않습니다.",
    ],
    whyClick: "왜 한 번 클릭할까요? 게임은 새로고침 버튼을 누르거나 다시 로그인할 때만 바뀐 필터를 불러옵니다. 대신 눌러 주려면 게임에 입력을 보내야 하는데, 앱은 절대 그렇게 하지 않습니다.",
    needs: "PC(Windows, Mac, Linux)에 데스크톱 앱이 필요합니다. PlayStation이나 Xbox에서는 필터가 자동으로 바뀌지 않습니다.",
    get: "앱 받기", more: "작동 방식 보기", shotAlt: "앱 Filters 페이지 맨 위의 LootSync: Off, LootSync (Auto)(선택됨), Manual. Frostbound 선택, 클래스는 게임에서 읽음.",
  },
};
