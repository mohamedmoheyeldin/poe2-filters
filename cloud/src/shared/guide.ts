/**
 * The install guide's facts, shared by the /guide page (web/src/pages/guide.tsx) and the page's
 * search data (cloud/src/seo.ts), so the FAQ people read and the FAQ search engines see match.
 */
import type { Lang } from "./i18n";
import { STRICTNESS, type Strictness } from "./lists";

export const FAQ: [string, string][] = [
  ["Where do I put a loot filter file?", "On Windows, put the .filter file in Documents\\My Games\\Path of Exile 2. On Linux with Steam (Proton) it's inside the game's compatdata folder under the same My Games path. Then in the game open Options, Game, Item Filter, pick it from the list and press the reload button next to it. Or type /itemfilter followed by the file name (without .filter) in chat."],
  ["Which strictness should I pick?", "Use Regular or Semi-Strict for the campaign. In maps, use Strict until you own about 5 Divine Orbs worth of items, then Very Strict. Go stricter when the screen feels busy, and looser when you're short of currency. The chooser on this page picks one for you."],
  ["How do I see items the filter hides?", "Hold Alt on PC (or press L3 on a controller) to show every hidden item for as long as you hold it. Nothing is ever deleted: hidden items are still on the ground."],
  ["Do filters work on PlayStation and Xbox?", "Consoles can't load files. A console player puts a filter on their pathofexile.com account from a PC or phone, and it appears in the game's filter list. The console guide shows every step."],
  ["How do I keep my filter up to date?", "Item tiers are updated during a league as new items arrive. The desktop app updates your filter in the background for free. On the website, download it again after an update, or open it in the editor and save straight into your game folder."],
  ["My filter doesn't show up in the game. What now?", "Check the file ends in .filter and not .filter.txt (turn on file name extensions in Windows Explorer), that it's directly in the Path of Exile 2 folder and not in a subfolder, and press the reload button next to the filter list."],
  ["Will a filter hide something valuable?", "Stricter filters hide cheap currency and plain gear on purpose, which is the point. Items the filter doesn't know yet, such as new items after a patch, always show. If you miss something, drop one strictness level or hold Alt."],
  ["Are the filters ready for Path of Exile 2 1.0?", "Yes. On launch day (11 December 2026) the Duelist and Shadow get their own ready-made filters for the campaign, maps and every ascendancy. Sword, dagger and trap rules turn on as soon as the game's new item names are confirmed, so a filter never breaks on items the game doesn't have yet. The desktop app updates your filter by itself; on the website, download it again after the update."],
  ["How do filters know what currency is worth?", "Each poe2filters.com filter starts from the site's own item tiers, then checks trade prices once a day and moves currency, omens, essences, runes, soul cores and fragments up when they become valuable. A cheap day on the market never hides an item the filter normally shows. Prices currently come from a public trade-price service, listed on the Credits page. The plan is to switch to Grinding Gear Games' official Currency Exchange data once the developer application is approved."],
  ["Is it free?", "Yes. Every filter, the editor, the desktop app and automatic updates are free, with no ads and no tracking cookies."],
];

/** The FAQ in the other languages (shared/i18n.ts), same questions in the same order. */
const FAQ_TR: Record<Exclude<Lang, "en">, [string, string][]> = {
  pt: [
    ["Onde coloco o arquivo do filtro de loot?", "No Windows, coloque o arquivo .filter em Documentos\\My Games\\Path of Exile 2. No Linux com Steam (Proton), fica dentro da pasta compatdata do jogo, no mesmo caminho My Games. Depois, no jogo, abra Opções, Jogo, Filtro de itens, escolha o filtro na lista e aperte o botão de recarregar ao lado. Ou digite /itemfilter seguido do nome do arquivo (sem .filter) no chat."],
    ["Qual rigor devo escolher?", "Use Regular ou Semi-Strict na campanha. Nos mapas, use Strict até ter uns 5 Divine Orbs em itens, depois Very Strict. Fique mais rigoroso quando a tela estiver poluída e menos quando faltar currency. O seletor nesta página escolhe um para você."],
    ["Como vejo os itens que o filtro esconde?", "Segure Alt no PC (ou aperte L3 no controle) para mostrar todos os itens escondidos enquanto segurar. Nada é apagado: os itens escondidos continuam no chão."],
    ["Os filtros funcionam no PlayStation e no Xbox?", "Consoles não carregam arquivos. Quem joga no console coloca o filtro na conta do pathofexile.com pelo PC ou celular, e ele aparece na lista de filtros do jogo. O guia de console mostra cada passo."],
    ["Como mantenho meu filtro atualizado?", "As tiers de itens são atualizadas durante a liga, conforme novos itens aparecem. O app para desktop atualiza seu filtro em segundo plano, de graça. No site, baixe de novo depois de uma atualização, ou abra no editor e salve direto na pasta do jogo."],
    ["Meu filtro não aparece no jogo. E agora?", "Confira se o arquivo termina em .filter e não em .filter.txt (ative as extensões de arquivo no Explorador do Windows), se está direto na pasta Path of Exile 2 e não numa subpasta, e aperte o botão de recarregar ao lado da lista de filtros."],
    ["Um filtro pode esconder algo valioso?", "Filtros mais rigorosos escondem currency barata e equipamentos comuns de propósito, essa é a ideia. Itens que o filtro ainda não conhece, como itens novos depois de um patch, sempre aparecem. Se sentir falta de algo, baixe um nível de rigor ou segure Alt."],
    ["Os filtros estão prontos para o Path of Exile 2 1.0?", "Sim. No dia do lançamento (11 de dezembro de 2026), Duelist e Shadow ganham filtros prontos para a campanha, os mapas e cada ascensão. As regras de espadas, adagas e armadilhas são ativadas assim que os nomes dos novos itens do jogo forem confirmados, então um filtro nunca quebra por causa de itens que o jogo ainda não tem. O app para desktop atualiza seu filtro sozinho; no site, baixe de novo depois da atualização."],
    ["Como os filtros sabem quanto vale cada currency?", "Cada filtro do poe2filters.com começa com as tiers de itens do próprio site e confere os preços de troca uma vez por dia, subindo currency, omens, essências, runas, soul cores e fragmentos quando ficam valiosos. Um dia de preços baixos nunca esconde um item que o filtro normalmente mostra. Hoje os preços vêm de um serviço público de preços, listado na página de Créditos. O plano é passar para os dados oficiais do Currency Exchange da Grinding Gear Games assim que o pedido de desenvolvedor for aprovado."],
    ["É grátis?", "Sim. Todos os filtros, o editor, o app para desktop e as atualizações automáticas são grátis, sem anúncios e sem cookies de rastreamento."],
  ],
  es: [
    ["¿Dónde pongo el archivo del filtro de loot?", "En Windows, pon el archivo .filter en Documentos\\My Games\\Path of Exile 2. En Linux con Steam (Proton) está dentro de la carpeta compatdata del juego, bajo la misma ruta My Games. Luego, en el juego, abre Opciones, Juego, Filtro de objetos, elige el filtro de la lista y pulsa el botón de recargar que está al lado. O escribe /itemfilter seguido del nombre del archivo (sin .filter) en el chat."],
    ["¿Qué nivel de rigor elijo?", "Usa Regular o Semi-Strict en la campaña. En los mapas, usa Strict hasta tener unos 5 Divine Orbs en objetos, y después Very Strict. Sube el rigor cuando la pantalla esté saturada y bájalo cuando te falte currency. El selector de esta página elige uno por ti."],
    ["¿Cómo veo los objetos que el filtro oculta?", "Mantén Alt en PC (o pulsa L3 en el mando) para mostrar todos los objetos ocultos mientras lo mantengas. No se borra nada: los objetos ocultos siguen en el suelo."],
    ["¿Los filtros funcionan en PlayStation y Xbox?", "Las consolas no pueden cargar archivos. Quien juega en consola pone el filtro en su cuenta de pathofexile.com desde un PC o un móvil, y aparece en la lista de filtros del juego. La guía de consola muestra cada paso."],
    ["¿Cómo mantengo mi filtro al día?", "Los tiers de objetos se actualizan durante la liga a medida que llegan objetos nuevos. La app de escritorio actualiza tu filtro en segundo plano, gratis. En la web, descárgalo otra vez después de una actualización, o ábrelo en el editor y guárdalo directamente en la carpeta del juego."],
    ["Mi filtro no aparece en el juego. ¿Qué hago?", "Comprueba que el archivo termine en .filter y no en .filter.txt (activa las extensiones de archivo en el Explorador de Windows), que esté directamente en la carpeta Path of Exile 2 y no en una subcarpeta, y pulsa el botón de recargar junto a la lista de filtros."],
    ["¿Un filtro puede ocultar algo valioso?", "Los filtros más estrictos ocultan a propósito la currency barata y el equipo común: de eso se trata. Los objetos que el filtro aún no conoce, como los nuevos tras un parche, siempre se muestran. Si echas algo en falta, baja un nivel de rigor o mantén Alt."],
    ["¿Los filtros están listos para Path of Exile 2 1.0?", "Sí. El día del lanzamiento (11 de diciembre de 2026), Duelist y Shadow tienen sus propios filtros listos para la campaña, los mapas y cada ascendencia. Las reglas de espadas, dagas y trampas se activan en cuanto se confirmen los nombres de los nuevos objetos del juego, así que un filtro nunca falla por objetos que el juego aún no tiene. La app de escritorio actualiza tu filtro sola; en la web, descárgalo otra vez después de la actualización."],
    ["¿Cómo saben los filtros cuánto vale cada currency?", "Cada filtro de poe2filters.com parte de los tiers de objetos del propio sitio y revisa los precios de comercio una vez al día, subiendo currency, omens, esencias, runas, soul cores y fragmentos cuando ganan valor. Un día de precios bajos nunca oculta un objeto que el filtro muestra normalmente. Por ahora los precios vienen de un servicio público de precios, citado en la página de Créditos. El plan es pasar a los datos oficiales del Currency Exchange de Grinding Gear Games en cuanto se apruebe la solicitud de desarrollador."],
    ["¿Es gratis?", "Sí. Todos los filtros, el editor, la app de escritorio y las actualizaciones automáticas son gratis, sin anuncios y sin cookies de rastreo."],
  ],
  de: [
    ["Wohin kommt die Lootfilter-Datei?", "Unter Windows legst du die .filter-Datei in Dokumente\\My Games\\Path of Exile 2. Unter Linux mit Steam (Proton) liegt sie im compatdata-Ordner des Spiels unter demselben My-Games-Pfad. Öffne dann im Spiel Optionen, Spiel, Gegenstandsfilter, wähle den Filter aus der Liste und klicke auf den Neu-laden-Knopf daneben. Oder tippe /itemfilter und den Dateinamen (ohne .filter) in den Chat."],
    ["Welche Strenge soll ich wählen?", "Nimm Regular oder Semi-Strict für die Kampagne. In Maps nimm Strict, bis du Gegenstände im Wert von etwa 5 Divine Orbs hast, danach Very Strict. Geh strenger, wenn der Bildschirm zu voll wird, und lockerer, wenn dir Currency fehlt. Die Auswahl auf dieser Seite schlägt dir eine vor."],
    ["Wie sehe ich, was der Filter versteckt?", "Halte am PC Alt gedrückt (oder drücke L3 am Controller), dann siehst du alle versteckten Gegenstände, solange du hältst. Nichts wird gelöscht: Versteckte Gegenstände liegen weiter am Boden."],
    ["Funktionieren Filter auf PlayStation und Xbox?", "Konsolen können keine Dateien laden. Wer auf Konsole spielt, legt den Filter vom PC oder Handy aus in seinem pathofexile.com-Konto ab, und er erscheint in der Filterliste im Spiel. Die Konsolen-Anleitung zeigt jeden Schritt."],
    ["Wie halte ich meinen Filter aktuell?", "Die Gegenstands-Tiers werden während einer Liga angepasst, wenn neue Gegenstände dazukommen. Die Desktop-App aktualisiert deinen Filter kostenlos im Hintergrund. Auf der Website lädst du ihn nach einem Update neu herunter, oder du öffnest ihn im Editor und speicherst ihn direkt in den Spielordner."],
    ["Mein Filter taucht im Spiel nicht auf. Was nun?", "Prüfe, ob die Datei auf .filter endet und nicht auf .filter.txt (Dateiendungen im Windows-Explorer einblenden), ob sie direkt im Ordner Path of Exile 2 liegt und nicht in einem Unterordner, und klicke auf den Neu-laden-Knopf neben der Filterliste."],
    ["Kann ein Filter etwas Wertvolles verstecken?", "Strengere Filter verstecken absichtlich billige Currency und einfache Ausrüstung, genau darum geht es. Gegenstände, die der Filter noch nicht kennt, etwa neue nach einem Patch, werden immer angezeigt. Fehlt dir etwas, geh eine Strenge runter oder halte Alt."],
    ["Sind die Filter bereit für Path of Exile 2 1.0?", "Ja. Am Launch-Tag (11. Dezember 2026) bekommen Duelist und Shadow eigene fertige Filter für Kampagne, Maps und jede Aszendenz. Regeln für Schwerter, Dolche und Fallen werden aktiv, sobald die Namen der neuen Gegenstände im Spiel bestätigt sind, damit ein Filter nie an Gegenständen scheitert, die es im Spiel noch nicht gibt. Die Desktop-App aktualisiert deinen Filter von selbst; auf der Website lädst du ihn nach dem Update neu herunter."],
    ["Woher wissen die Filter, was Currency wert ist?", "Jeder poe2filters.com-Filter beginnt mit den eigenen Item-Tiers der Seite und prüft einmal am Tag die Handelspreise: Currency, Omens, Essenzen, Runen, Soul Cores und Fragmente steigen auf, wenn sie wertvoll werden. Ein billiger Markttag versteckt nie einen Gegenstand, den der Filter sonst zeigt. Die Preise kommen derzeit von einem öffentlichen Preisdienst, der auf der Credits-Seite genannt ist. Geplant ist der Wechsel zu den offiziellen Currency-Exchange-Daten von Grinding Gear Games, sobald der Entwicklerantrag genehmigt ist."],
    ["Ist es kostenlos?", "Ja. Alle Filter, der Editor, die Desktop-App und die automatischen Updates sind kostenlos, ohne Werbung und ohne Tracking-Cookies."],
  ],
  ru: [
    ["Куда положить файл фильтра лута?", "В Windows положите файл .filter в Документы\\My Games\\Path of Exile 2. В Linux со Steam (Proton) он лежит в папке compatdata игры, по тому же пути My Games. Затем в игре откройте Настройки, Игра, Фильтр предметов, выберите фильтр в списке и нажмите кнопку перезагрузки рядом с ним. Или напишите в чат /itemfilter и имя файла (без .filter)."],
    ["Какую строгость выбрать?", "В кампании берите Regular или Semi-Strict. На картах берите Strict, пока у вас нет предметов примерно на 5 Divine Orb, потом Very Strict. Делайте строже, когда на экране слишком много всего, и мягче, когда не хватает валюты. Подборщик на этой странице выберет за вас."],
    ["Как увидеть предметы, которые фильтр скрывает?", "Удерживайте Alt на ПК (или нажмите L3 на геймпаде), и все скрытые предметы будут видны, пока вы держите кнопку. Ничего не удаляется: скрытые предметы остаются на земле."],
    ["Работают ли фильтры на PlayStation и Xbox?", "Консоли не умеют загружать файлы. Игрок на консоли добавляет фильтр в свой аккаунт на pathofexile.com с ПК или телефона, и он появляется в списке фильтров в игре. В руководстве для консолей показан каждый шаг."],
    ["Как держать фильтр актуальным?", "Тиры предметов обновляются в течение лиги, когда появляются новые предметы. Приложение для ПК бесплатно обновляет ваш фильтр в фоне. На сайте скачайте фильтр заново после обновления или откройте его в редакторе и сохраните прямо в папку игры."],
    ["Фильтр не появляется в игре. Что делать?", "Проверьте, что файл заканчивается на .filter, а не на .filter.txt (включите расширения файлов в Проводнике Windows), что он лежит прямо в папке Path of Exile 2, а не в подпапке, и нажмите кнопку перезагрузки рядом со списком фильтров."],
    ["Может ли фильтр скрыть что-то ценное?", "Строгие фильтры специально скрывают дешёвую валюту и простые вещи, в этом их смысл. Предметы, которых фильтр ещё не знает, например новые после патча, всегда показываются. Если чего-то не хватает, снизьте строгость на один уровень или удерживайте Alt."],
    ["Готовы ли фильтры к Path of Exile 2 1.0?", "Да. В день запуска (11 декабря 2026) Duelist и Shadow получают свои готовые фильтры для кампании, карт и каждого восхождения. Правила для мечей, кинжалов и ловушек включатся, как только подтвердятся названия новых предметов в игре, поэтому фильтр никогда не ломается из-за предметов, которых в игре ещё нет. Приложение для ПК обновит фильтр само; на сайте скачайте его заново после обновления."],
    ["Откуда фильтры знают, сколько стоит валюта?", "Каждый фильтр poe2filters.com начинается с собственных тиров предметов сайта и раз в день сверяется с торговыми ценами: валюта, омены, эссенции, руны, soul cores и фрагменты поднимаются выше, когда дорожают. Дешёвый день на рынке никогда не скроет предмет, который фильтр обычно показывает. Сейчас цены берутся из публичного сервиса цен, указанного на странице Credits. В планах — перейти на официальные данные Currency Exchange от Grinding Gear Games, как только будет одобрена заявка разработчика."],
    ["Это бесплатно?", "Да. Все фильтры, редактор, приложение для ПК и автоматические обновления бесплатны, без рекламы и без отслеживающих cookie."],
  ],
  ko: [
    ["아이템 필터 파일은 어디에 넣나요?", "Windows에서는 .filter 파일을 문서\\My Games\\Path of Exile 2 폴더에 넣으세요. Linux의 Steam(Proton)에서는 게임의 compatdata 폴더 안, 같은 My Games 경로에 있습니다. 그다음 게임에서 옵션, 게임, 아이템 필터를 열고 목록에서 필터를 고른 뒤 옆의 새로고침 버튼을 누르세요. 또는 채팅에 /itemfilter와 파일 이름(.filter 제외)을 입력하세요."],
    ["엄격도는 무엇을 골라야 하나요?", "캠페인에서는 Regular나 Semi-Strict를 쓰세요. 지도에서는 아이템 가치가 Divine Orb 5개쯤 될 때까지 Strict, 그 뒤로는 Very Strict를 쓰세요. 화면이 너무 복잡하면 더 엄격하게, 화폐가 부족하면 더 느슨하게 바꾸세요. 이 페이지의 선택 도구가 대신 골라 줍니다."],
    ["필터가 숨긴 아이템은 어떻게 보나요?", "PC에서는 Alt를 누르고 있으면(컨트롤러는 L3) 누르는 동안 숨겨진 아이템이 모두 보입니다. 아무것도 지워지지 않습니다. 숨겨진 아이템은 바닥에 그대로 있습니다."],
    ["플레이스테이션과 Xbox에서도 필터가 되나요?", "콘솔은 파일을 불러올 수 없습니다. 콘솔 플레이어는 PC나 휴대폰으로 pathofexile.com 계정에 필터를 올리면 게임의 필터 목록에 나타납니다. 콘솔 가이드에서 모든 단계를 볼 수 있습니다."],
    ["필터를 최신 상태로 유지하려면?", "아이템 티어는 리그 중 새 아이템이 나올 때마다 업데이트됩니다. 데스크톱 앱은 무료로 백그라운드에서 필터를 업데이트합니다. 웹사이트에서는 업데이트 후 다시 다운로드하거나, 편집기에서 열어 게임 폴더에 바로 저장하세요."],
    ["게임에 필터가 보이지 않아요. 어떻게 하죠?", "파일 이름이 .filter.txt가 아니라 .filter로 끝나는지(Windows 탐색기에서 파일 확장명 표시를 켜세요), 하위 폴더가 아니라 Path of Exile 2 폴더 바로 안에 있는지 확인하고, 필터 목록 옆의 새로고침 버튼을 누르세요."],
    ["필터가 값비싼 아이템을 숨길 수도 있나요?", "엄격한 필터는 일부러 싼 화폐와 평범한 장비를 숨깁니다. 그게 목적이에요. 패치 후 새 아이템처럼 필터가 아직 모르는 아이템은 항상 보입니다. 놓치는 게 있다면 엄격도를 한 단계 낮추거나 Alt를 누르세요."],
    ["필터가 패스 오브 엑자일 2 1.0에 맞춰져 있나요?", "네. 출시일(2026년 12월 11일)에 Duelist와 Shadow는 캠페인, 지도, 모든 전직용으로 준비된 필터를 받습니다. 검, 단검, 함정 규칙은 게임의 새 아이템 이름이 확정되는 즉시 켜지므로, 게임에 아직 없는 아이템 때문에 필터가 깨지는 일은 없습니다. 데스크톱 앱은 필터를 알아서 업데이트하고, 웹사이트에서는 업데이트 후 다시 다운로드하세요."],
    ["필터는 화폐 가치를 어떻게 아나요?", "모든 poe2filters.com 필터는 사이트 자체 아이템 티어에서 시작해 하루에 한 번 거래 가격을 확인하고, 가치가 오른 화폐, 오멘, 에센스, 룬, 소울 코어, 조각을 더 높은 티어로 올립니다. 시세가 낮은 날에도 필터가 평소 보여 주는 아이템을 숨기지 않습니다. 현재 가격은 크레딧 페이지에 표기된 공개 시세 서비스에서 가져옵니다. 개발자 신청이 승인되면 Grinding Gear Games의 공식 Currency Exchange 데이터로 전환할 계획입니다."],
    ["무료인가요?", "네. 모든 필터, 편집기, 데스크톱 앱, 자동 업데이트가 무료이며 광고도 추적 쿠키도 없습니다."],
  ],
};

/** The FAQ in a language. */
export const faqFor = (lang: Lang): [string, string][] => (lang === "en" ? FAQ : FAQ_TR[lang]);

export type Stage = "campaign" | "early-maps" | "endgame";

/** The strictness to start with, from where you are and roughly how many Divine Orbs you own. */
export function suggestStrictness(stage: Stage, divines: number): Strictness {
  if (stage === "campaign") return divines >= 5 ? "semi-strict" : "regular";
  if (stage === "early-maps") return divines >= 5 ? "strict" : "semi-strict";
  if (divines >= 100) return "uber-strict";
  if (divines >= 5) return "very-strict";
  return "strict";
}

/** One step looser and one step stricter, for "too busy" or "missing currency". */
export function neighbors(s: Strictness): { looser: Strictness | null; stricter: Strictness | null } {
  const i = STRICTNESS.indexOf(s);
  return { looser: i > 0 ? STRICTNESS[i - 1] : null, stricter: i < STRICTNESS.length - 1 ? STRICTNESS[i + 1] : null };
}
