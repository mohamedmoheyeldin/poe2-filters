/**
 * /lootsync, the "Your class" section: class and strictness are two separate choices, and each
 * one follows the game (LootSync (Auto)) or stays where the player put it. Choice names
 * ("LootSync (Auto)", "Any class") stay in English: that's what the site and the app show.
 *
 * Keep it true to the app (src-tauri/src/matcher.rs): the class is only in the level-up line,
 * so a new character is known after its first level-up, and until then the filter is Any class.
 */
import type { Lang } from ".";

export interface AutoClassText {
  title: string; lead: string;
  /** LootSync (Auto), Any class, one class: [name, what it does]. */
  options: [string, string][];
  notes: string[];
  logCaption: string;
  faq: [string, string][];
}

export const AUTO_CLASS: Record<Lang, AutoClassText> = {
  en: {
    title: "Your class: from the game, Any class or one class",
    lead: "Class and strictness are two separate choices. Each one can follow the game or stay where you put it, so you decide how much LootSync does.",
    options: [
      ["LootSync (Auto)", "The app reads your class from the game and uses the filter built for it: that class's weapons stand out, and weapons for other classes are hidden sooner while you level. Play another character and the filter follows it."],
      ["Any class", "The filter never looks at your class. Every class's gear is treated the same and only the strictness moves. Good when you play many characters or collect gear for others."],
      ["One class", "Pick Warrior, Monk or any other class and the filter stays built for it, whichever character you log in with."],
    ],
    notes: [
      "The game writes your class in one place only: the line it adds when you level up. So the app knows a new character after its first level-up, a few minutes into the game. Until then your file holds the Any class version.",
      "When your class becomes known or changes, the app writes that class's version into the same file and tells you to press reload, the same way it does for strictness. If both change together, it's still one reload.",
      "Strictness has the same control: leave it on **LootSync (Auto)** or pick one strictness and it stays. Class from the game with a fixed strictness, a fixed class with Auto strictness, both Auto or both fixed all work.",
      "NeverSink's filter has no class versions, so only its strictness changes.",
    ],
    logCaption: "What the game writes when you level up. The app reads the class and the level; the name stays on your PC.",
    faq: [
      ["When does the filter for my class load?", "After your character's first level-up while the app is running, plus one click on reload. Before that the app can't know the class, because the game only writes it when you level up, so the file holds the Any class version."],
      ["Can I keep Any class and still use Auto strictness?", "Yes. Class and strictness are separate. Set class to Any class and strictness to LootSync (Auto), or the other way around, or fix both."],
      ["Does reading my class work in every game language?", "It is confirmed with the game set to English. With another game language the level-up line may read differently; then the class stays on Any class and strictness still changes. Picking your class yourself always works."],
    ],
  },
  pt: {
    title: "Sua classe: do jogo, Any class ou uma classe",
    lead: "Classe e rigor são duas escolhas separadas. Cada uma pode seguir o jogo ou ficar onde você colocou, então você decide o quanto o LootSync faz.",
    options: [
      ["LootSync (Auto)", "O app lê sua classe no jogo e usa o filtro feito para ela: as armas dessa classe ganham destaque e as armas de outras classes somem mais cedo enquanto você sobe de nível. Jogue com outro personagem e o filtro acompanha."],
      ["Any class", "O filtro nunca olha para sua classe. Os itens de todas as classes são tratados do mesmo jeito e só o rigor muda. Bom para quem joga com vários personagens ou junta itens para outros."],
      ["Uma classe", "Escolha Warrior, Monk ou qualquer outra classe e o filtro fica feito para ela, seja qual for o personagem que você usar."],
    ],
    notes: [
      "O jogo escreve sua classe em um só lugar: a linha que ele adiciona quando você sobe de nível. Por isso o app conhece um personagem novo depois da primeira subida de nível, poucos minutos depois de começar. Até lá, seu arquivo fica com a versão Any class.",
      "Quando sua classe fica conhecida ou muda, o app grava a versão dessa classe no mesmo arquivo e avisa para você apertar recarregar, do mesmo jeito que faz com o rigor. Se os dois mudarem juntos, continua sendo um só recarregar.",
      "O rigor tem o mesmo controle: deixe em **LootSync (Auto)** ou escolha um rigor e ele fica. Classe do jogo com rigor fixo, classe fixa com rigor Auto, os dois em Auto ou os dois fixos: tudo funciona.",
      "O filtro do NeverSink não tem versões por classe, então só o rigor dele muda.",
    ],
    logCaption: "O que o jogo escreve quando você sobe de nível. O app lê a classe e o nível; o nome fica no seu PC.",
    faq: [
      ["Quando o filtro da minha classe é carregado?", "Depois da primeira subida de nível do personagem com o app aberto, mais um clique em recarregar. Antes disso o app não tem como saber a classe, porque o jogo só a escreve quando você sobe de nível; até lá o arquivo fica com a versão Any class."],
      ["Posso manter Any class e usar o rigor Auto?", "Sim. Classe e rigor são separados. Deixe a classe em Any class e o rigor em LootSync (Auto), ou o contrário, ou fixe os dois."],
      ["A leitura da classe funciona em todos os idiomas do jogo?", "Está confirmada com o jogo em inglês. Em outro idioma a linha de subida de nível pode ser diferente; nesse caso a classe fica em Any class e o rigor continua mudando. Escolher a classe você mesmo sempre funciona."],
    ],
  },
  es: {
    title: "Tu clase: desde el juego, Any class o una clase",
    lead: "La clase y el rigor son dos elecciones separadas. Cada una puede seguir al juego o quedarse donde la pusiste, así que tú decides cuánto hace LootSync.",
    options: [
      ["LootSync (Auto)", "La app lee tu clase en el juego y usa el filtro hecho para ella: las armas de esa clase destacan y las de otras clases se ocultan antes mientras subes de nivel. Juega con otro personaje y el filtro lo sigue."],
      ["Any class", "El filtro nunca mira tu clase. Los objetos de todas las clases se tratan igual y solo cambia el rigor. Va bien si juegas con muchos personajes o reúnes objetos para otros."],
      ["Una clase", "Elige Warrior, Monk o cualquier otra clase y el filtro queda hecho para ella, entres con el personaje que entres."],
    ],
    notes: [
      "El juego escribe tu clase en un solo lugar: la línea que añade cuando subes de nivel. Por eso la app conoce un personaje nuevo después de su primera subida de nivel, a los pocos minutos de empezar. Hasta entonces tu archivo tiene la versión Any class.",
      "Cuando tu clase se conoce o cambia, la app escribe la versión de esa clase en el mismo archivo y te avisa para que pulses recargar, igual que con el rigor. Si cambian los dos a la vez, sigue siendo una sola recarga.",
      "El rigor tiene el mismo control: déjalo en **LootSync (Auto)** o elige un rigor y se queda. Clase desde el juego con rigor fijo, clase fija con rigor Auto, los dos en Auto o los dos fijos: todo funciona.",
      "El filtro de NeverSink no tiene versiones por clase, así que solo cambia su rigor.",
    ],
    logCaption: "Lo que el juego escribe cuando subes de nivel. La app lee la clase y el nivel; el nombre se queda en tu PC.",
    faq: [
      ["¿Cuándo se carga el filtro de mi clase?", "Después de la primera subida de nivel del personaje con la app abierta, más un clic en recargar. Antes la app no puede saber la clase, porque el juego solo la escribe cuando subes de nivel; hasta entonces el archivo tiene la versión Any class."],
      ["¿Puedo dejar Any class y usar el rigor Auto?", "Sí. La clase y el rigor van por separado. Pon la clase en Any class y el rigor en LootSync (Auto), o al revés, o fija los dos."],
      ["¿La lectura de la clase funciona en todos los idiomas del juego?", "Está confirmada con el juego en inglés. En otro idioma la línea de subida de nivel puede ser distinta; entonces la clase se queda en Any class y el rigor sigue cambiando. Elegir tú la clase siempre funciona."],
    ],
  },
  de: {
    title: "Deine Klasse: aus dem Spiel, Any class oder eine Klasse",
    lead: "Klasse und Strenge sind zwei getrennte Entscheidungen. Jede kann dem Spiel folgen oder dort bleiben, wo du sie hingestellt hast. Du bestimmst also, wie viel LootSync übernimmt.",
    options: [
      ["LootSync (Auto)", "Die App liest deine Klasse aus dem Spiel und nimmt den Filter, der für sie gebaut ist: Die Waffen dieser Klasse fallen auf, und Waffen anderer Klassen werden beim Leveln früher ausgeblendet. Spielst du einen anderen Charakter, folgt der Filter."],
      ["Any class", "Der Filter schaut nie auf deine Klasse. Die Ausrüstung aller Klassen wird gleich behandelt, nur die Strenge ändert sich. Gut, wenn du viele Charaktere spielst oder Ausrüstung für andere sammelst."],
      ["Eine Klasse", "Wähle Warrior, Monk oder eine andere Klasse, und der Filter bleibt für sie gebaut, egal mit welchem Charakter du dich einloggst."],
    ],
    notes: [
      "Das Spiel schreibt deine Klasse nur an einer Stelle: in die Zeile, die es bei einem Levelaufstieg hinzufügt. Deshalb kennt die App einen neuen Charakter nach seinem ersten Levelaufstieg, wenige Minuten nach dem Start. Bis dahin enthält deine Datei die Version Any class.",
      "Wird deine Klasse bekannt oder ändert sie sich, schreibt die App die Version dieser Klasse in dieselbe Datei und sagt dir, dass du neu laden sollst, genau wie bei der Strenge. Ändert sich beides zusammen, bleibt es bei einem Neuladen.",
      "Für die Strenge gilt dasselbe: Lass sie auf **LootSync (Auto)** oder wähle eine Strenge, dann bleibt sie. Klasse aus dem Spiel mit fester Strenge, feste Klasse mit Auto-Strenge, beides Auto oder beides fest: Alles funktioniert.",
      "NeverSinks Filter hat keine Klassenversionen, bei ihm ändert sich also nur die Strenge.",
    ],
    logCaption: "Was das Spiel bei einem Levelaufstieg schreibt. Die App liest Klasse und Level; der Name bleibt auf deinem PC.",
    faq: [
      ["Wann wird der Filter für meine Klasse geladen?", "Nach dem ersten Levelaufstieg des Charakters bei laufender App, plus ein Klick auf Neuladen. Vorher kann die App die Klasse nicht kennen, weil das Spiel sie nur beim Levelaufstieg schreibt; bis dahin enthält die Datei die Version Any class."],
      ["Kann ich Any class behalten und trotzdem die Auto-Strenge nutzen?", "Ja. Klasse und Strenge sind getrennt. Stell die Klasse auf Any class und die Strenge auf LootSync (Auto), oder umgekehrt, oder leg beides fest."],
      ["Funktioniert das Lesen der Klasse in jeder Spielsprache?", "Bestätigt ist es mit dem Spiel auf Englisch. In einer anderen Spielsprache kann die Zeile zum Levelaufstieg anders lauten; dann bleibt die Klasse auf Any class und die Strenge ändert sich weiterhin. Die Klasse selbst zu wählen funktioniert immer."],
    ],
  },
  ru: {
    title: "Ваш класс: из игры, Any class или один класс",
    lead: "Класс и строгость выбираются отдельно. Каждый выбор может следовать за игрой или оставаться там, где вы его поставили, так что вы сами решаете, сколько делает LootSync.",
    options: [
      ["LootSync (Auto)", "Приложение читает ваш класс из игры и берёт фильтр, собранный для него: оружие этого класса выделяется, а оружие других классов скрывается раньше, пока вы качаетесь. Зайдёте другим персонажем, и фильтр подстроится под него."],
      ["Any class", "Фильтр не смотрит на класс. Вещи всех классов показываются одинаково, меняется только строгость. Удобно, если у вас много персонажей или вы собираете вещи для других."],
      ["Один класс", "Выберите Warrior, Monk или любой другой класс, и фильтр останется собранным для него, каким бы персонажем вы ни зашли."],
    ],
    notes: [
      "Игра пишет ваш класс только в одном месте: в строке, которую она добавляет при повышении уровня. Поэтому приложение узнаёт нового персонажа после его первого повышения уровня, через несколько минут после начала. До этого в файле лежит версия Any class.",
      "Когда класс становится известен или меняется, приложение записывает версию для этого класса в тот же файл и просит нажать перезагрузку, так же как со строгостью. Если меняется и то и другое, перезагрузка всё равно одна.",
      "Строгостью вы управляете так же: оставьте **LootSync (Auto)** или выберите одну строгость, и она останется. Класс из игры с фиксированной строгостью, фиксированный класс с авто-строгостью, оба авто или оба фиксированные: работает любое сочетание.",
      "У фильтра NeverSink нет версий по классам, поэтому у него меняется только строгость.",
    ],
    logCaption: "Что игра пишет при повышении уровня. Приложение читает класс и уровень; имя остаётся на вашем ПК.",
    faq: [
      ["Когда загрузится фильтр для моего класса?", "После первого повышения уровня персонажа при запущенном приложении и одного нажатия на перезагрузку. До этого приложение не может знать класс, потому что игра пишет его только при повышении уровня; пока в файле версия Any class."],
      ["Можно оставить Any class и пользоваться авто-строгостью?", "Да. Класс и строгость независимы. Поставьте класс на Any class, а строгость на LootSync (Auto), или наоборот, или зафиксируйте оба."],
      ["Чтение класса работает на любом языке игры?", "Это подтверждено для игры на английском. На другом языке строка о повышении уровня может выглядеть иначе; тогда класс останется Any class, а строгость продолжит меняться. Выбрать класс самому можно всегда."],
    ],
  },
  ko: {
    title: "내 클래스: 게임에서 읽기, Any class, 또는 한 클래스",
    lead: "클래스와 엄격도는 따로 고릅니다. 각각 게임을 따라가게 하거나 정한 대로 둘 수 있어서, LootSync가 얼마나 맡을지는 직접 정합니다.",
    options: [
      ["LootSync (Auto)", "앱이 게임에서 클래스를 읽고 그 클래스용 필터를 씁니다. 해당 클래스의 무기는 눈에 띄고, 다른 클래스의 무기는 레벨링 중에 더 일찍 숨겨집니다. 다른 캐릭터로 플레이하면 필터도 따라갑니다."],
      ["Any class", "필터가 클래스를 보지 않습니다. 모든 클래스의 장비를 똑같이 다루고 엄격도만 바뀝니다. 캐릭터를 여럿 키우거나 다른 사람을 위해 장비를 모을 때 좋습니다."],
      ["한 클래스", "Warrior, Monk 등 원하는 클래스를 고르면 어떤 캐릭터로 접속하든 필터는 그 클래스용으로 유지됩니다."],
    ],
    notes: [
      "게임은 클래스를 한 곳에만 기록합니다. 레벨이 오를 때 추가하는 줄입니다. 그래서 앱은 새 캐릭터를 첫 레벨 업 이후, 시작하고 몇 분 뒤에 알게 됩니다. 그때까지 파일에는 Any class 버전이 들어 있습니다.",
      "클래스를 알게 되거나 클래스가 바뀌면 앱이 그 클래스용 버전을 같은 파일에 쓰고, 엄격도 때와 똑같이 새로고침을 누르라고 알려 줍니다. 둘이 함께 바뀌어도 새로고침은 한 번입니다.",
      "엄격도도 똑같이 정할 수 있습니다. **LootSync (Auto)**로 두거나 엄격도 하나를 고르면 그대로 유지됩니다. 게임에서 읽은 클래스에 고정 엄격도, 고정 클래스에 자동 엄격도, 둘 다 자동, 둘 다 고정 모두 됩니다.",
      "NeverSink 필터에는 클래스별 버전이 없어서 엄격도만 바뀝니다.",
    ],
    logCaption: "레벨이 오를 때 게임이 기록하는 내용입니다. 앱은 클래스와 레벨을 읽고, 이름은 PC 밖으로 나가지 않습니다.",
    faq: [
      ["내 클래스용 필터는 언제 불러오나요?", "앱이 켜진 상태에서 캐릭터가 처음 레벨 업을 한 뒤, 새로고침을 한 번 누르면 됩니다. 게임이 레벨 업 때만 클래스를 기록하기 때문에 그 전에는 앱이 클래스를 알 수 없고, 그동안 파일에는 Any class 버전이 들어 있습니다."],
      ["Any class로 두고 자동 엄격도만 쓸 수 있나요?", "네. 클래스와 엄격도는 별개입니다. 클래스는 Any class, 엄격도는 LootSync (Auto)로 두거나 그 반대로, 또는 둘 다 고정할 수 있습니다."],
      ["클래스 읽기는 모든 게임 언어에서 되나요?", "게임 언어가 영어일 때 확인되었습니다. 다른 언어에서는 레벨 업 줄이 다르게 적힐 수 있고, 그러면 클래스는 Any class로 남고 엄격도는 계속 바뀝니다. 클래스를 직접 고르는 방법은 언제나 됩니다."],
    ],
  },
};
