/**
 * /report: "Report a bug" and "Feedback & suggestions". Its words in every language.
 * Feature names (Adaptive Filtering, Adaptive Intensity...) stay in English, as the app shows them.
 */
import type { Lang } from ".";

export interface ReportText {
  title: string; lead: string;
  kindLabel: string; kinds: { bug: string; filter: string; feedback: string };
  whereLabel: string; where: string[];
  titleLabel: string; titleHint: string;
  happened: string; happenedFeedback: string; expected: string; steps: string;
  aboutTitle: string; aboutHint: string;
  app: string; data: string; os: string; game: string; look: string; settings: string; cls: string; level: string;
  details: string; detailsHint: string;
  contact: string; contactHint: string;
  screenshot: string;
  send: string; sending: string;
  needTitle: string; needText: string; needCheck: string;
  thanksTitle: string; thanks: string; thanksIssue: string; another: string;
  failed: string;
  privacy: string; github: string;
}

export const REPORT: Record<Lang, ReportText> = {
  en: {
    title: "Report a bug or send feedback",
    lead: "Something not working, a filter hiding the wrong thing, or an idea to make this better? Tell me here. No account needed.",
    kindLabel: "What is this about?", kinds: { bug: "A bug", filter: "A filter issue", feedback: "Feedback or a suggestion" },
    whereLabel: "Where", where: ["Desktop app", "Adaptive Filtering", "Website", "A filter in game", "Something else"],
    titleLabel: "Short summary", titleHint: "One line, like “The Reload Alert shows in the wrong corner”.",
    happened: "What happened?", happenedFeedback: "Your feedback or idea", expected: "What did you expect?", steps: "Steps to make it happen again",
    aboutTitle: "About your setup", aboutHint: "All optional. The more of it you fill in, the faster a bug gets found.",
    app: "App version", data: "Adaptive data version", os: "System", game: "Game version", look: "Filter (look)", settings: "Adaptive settings (Auto or Custom, intensity, toggles)", cls: "Class / ascendancy", level: "Level",
    details: "Details from the app", detailsHint: "In the app, “Report a problem” copies these for you. Paste them here and remove anything you'd rather not share.",
    contact: "Contact (optional)", contactHint: "An email or Discord name if you'd like an answer. It is kept private and never shown publicly.",
    screenshot: "Have a screenshot? After sending, you get a link where you can add it.",
    send: "Send", sending: "Sending…",
    needTitle: "Write a short summary first (at least 8 characters).", needText: "Say what happened, or what you'd like changed.", needCheck: "Finish the robot check first.",
    thanksTitle: "Thank you", thanks: "Your report arrived. I read every one.", thanksIssue: "It is now a public issue on GitHub, where you can follow it and add a screenshot:", another: "Send another",
    failed: "That didn't work. Try again in a moment, or open an issue on GitHub.",
    privacy: "What you write here is stored to handle the report and may be posted as a public GitHub issue, without your contact details.", github: "Prefer GitHub? Open an issue there",
  },
  pt: {
    title: "Relatar um bug ou enviar feedback",
    lead: "Algo não funciona, um filtro esconde a coisa errada, ou você tem uma ideia para melhorar? Conte aqui. Sem conta.",
    kindLabel: "Sobre o que é?", kinds: { bug: "Um bug", filter: "Um problema em um filtro", feedback: "Feedback ou sugestão" },
    whereLabel: "Onde", where: ["App para PC", "Adaptive Filtering", "Site", "Um filtro no jogo", "Outra coisa"],
    titleLabel: "Resumo curto", titleHint: "Uma linha, como “O Reload Alert aparece no canto errado”.",
    happened: "O que aconteceu?", happenedFeedback: "Seu feedback ou ideia", expected: "O que você esperava?", steps: "Passos para acontecer de novo",
    aboutTitle: "Sobre sua configuração", aboutHint: "Tudo opcional. Quanto mais você preencher, mais rápido um bug é encontrado.",
    app: "Versão do app", data: "Versão dos dados do Adaptive", os: "Sistema", game: "Versão do jogo", look: "Filtro (visual)", settings: "Ajustes do Adaptive (Auto ou Custom, intensidade, opções)", cls: "Classe / ascendência", level: "Nível",
    details: "Detalhes do app", detailsHint: "No app, “Report a problem” copia isso para você. Cole aqui e remova o que preferir não compartilhar.",
    contact: "Contato (opcional)", contactHint: "Um email ou nome no Discord, se quiser resposta. Fica privado e nunca é mostrado publicamente.",
    screenshot: "Tem uma captura de tela? Depois de enviar, você recebe um link onde pode adicioná-la.",
    send: "Enviar", sending: "Enviando…",
    needTitle: "Escreva primeiro um resumo curto (pelo menos 8 caracteres).", needText: "Diga o que aconteceu, ou o que você gostaria que mudasse.", needCheck: "Conclua primeiro a verificação anti-robô.",
    thanksTitle: "Obrigado", thanks: "Seu relato chegou. Leio todos.", thanksIssue: "Agora ele é uma issue pública no GitHub, onde você pode acompanhar e adicionar uma captura de tela:", another: "Enviar outro",
    failed: "Não funcionou. Tente de novo em instantes, ou abra uma issue no GitHub.",
    privacy: "O que você escreve aqui é guardado para tratar o relato e pode ser publicado como uma issue pública no GitHub, sem seus dados de contato.", github: "Prefere o GitHub? Abra uma issue lá",
  },
  es: {
    title: "Reportar un error o enviar comentarios",
    lead: "¿Algo no funciona, un filtro oculta lo que no debe, o tienes una idea para mejorarlo? Cuéntamelo aquí. Sin cuenta.",
    kindLabel: "¿De qué se trata?", kinds: { bug: "Un error", filter: "Un problema con un filtro", feedback: "Un comentario o sugerencia" },
    whereLabel: "Dónde", where: ["App de escritorio", "Adaptive Filtering", "Sitio web", "Un filtro en el juego", "Otra cosa"],
    titleLabel: "Resumen corto", titleHint: "Una línea, como “El Reload Alert aparece en la esquina equivocada”.",
    happened: "¿Qué pasó?", happenedFeedback: "Tu comentario o idea", expected: "¿Qué esperabas?", steps: "Pasos para que vuelva a ocurrir",
    aboutTitle: "Sobre tu configuración", aboutHint: "Todo opcional. Cuanto más rellenes, antes se encuentra un error.",
    app: "Versión de la app", data: "Versión de los datos de Adaptive", os: "Sistema", game: "Versión del juego", look: "Filtro (estilo)", settings: "Ajustes de Adaptive (Auto o Custom, intensidad, opciones)", cls: "Clase / ascendencia", level: "Nivel",
    details: "Detalles de la app", detailsHint: "En la app, “Report a problem” los copia por ti. Pégalos aquí y quita lo que prefieras no compartir.",
    contact: "Contacto (opcional)", contactHint: "Un correo o nombre de Discord si quieres respuesta. Se mantiene privado y nunca se muestra públicamente.",
    screenshot: "¿Tienes una captura de pantalla? Tras enviar, recibes un enlace donde puedes añadirla.",
    send: "Enviar", sending: "Enviando…",
    needTitle: "Escribe primero un resumen corto (al menos 8 caracteres).", needText: "Di qué pasó, o qué te gustaría que cambiara.", needCheck: "Completa primero la comprobación antirrobots.",
    thanksTitle: "Gracias", thanks: "Tu reporte llegó. Los leo todos.", thanksIssue: "Ahora es una incidencia pública en GitHub, donde puedes seguirla y añadir una captura:", another: "Enviar otro",
    failed: "No funcionó. Inténtalo de nuevo en un momento, o abre una incidencia en GitHub.",
    privacy: "Lo que escribes aquí se guarda para gestionar el reporte y puede publicarse como una incidencia pública en GitHub, sin tus datos de contacto.", github: "¿Prefieres GitHub? Abre una incidencia allí",
  },
  de: {
    title: "Fehler melden oder Feedback senden",
    lead: "Etwas funktioniert nicht, ein Filter blendet das Falsche aus, oder du hast eine Idee? Schreib es mir hier. Ohne Konto.",
    kindLabel: "Worum geht es?", kinds: { bug: "Ein Fehler", filter: "Ein Filterproblem", feedback: "Feedback oder ein Vorschlag" },
    whereLabel: "Wo", where: ["Desktop-App", "Adaptive Filtering", "Website", "Ein Filter im Spiel", "Etwas anderes"],
    titleLabel: "Kurze Zusammenfassung", titleHint: "Eine Zeile, etwa „Der Reload Alert erscheint in der falschen Ecke“.",
    happened: "Was ist passiert?", happenedFeedback: "Dein Feedback oder deine Idee", expected: "Was hast du erwartet?", steps: "Schritte, damit es wieder passiert",
    aboutTitle: "Zu deinem Setup", aboutHint: "Alles freiwillig. Je mehr du ausfüllst, desto schneller wird ein Fehler gefunden.",
    app: "App-Version", data: "Version der Adaptive-Daten", os: "System", game: "Spielversion", look: "Filter (Look)", settings: "Adaptive-Einstellungen (Auto oder Custom, Intensität, Schalter)", cls: "Klasse / Aufstieg", level: "Level",
    details: "Details aus der App", detailsHint: "In der App kopiert „Report a problem“ sie für dich. Füge sie hier ein und entferne, was du nicht teilen möchtest.",
    contact: "Kontakt (freiwillig)", contactHint: "Eine E-Mail-Adresse oder ein Discord-Name, wenn du eine Antwort möchtest. Bleibt privat und wird nie öffentlich gezeigt.",
    screenshot: "Du hast einen Screenshot? Nach dem Senden bekommst du einen Link, unter dem du ihn hinzufügen kannst.",
    send: "Senden", sending: "Wird gesendet…",
    needTitle: "Schreibe zuerst eine kurze Zusammenfassung (mindestens 8 Zeichen).", needText: "Sag, was passiert ist oder was du dir anders wünschst.", needCheck: "Schließe zuerst die Roboterprüfung ab.",
    thanksTitle: "Danke", thanks: "Deine Meldung ist angekommen. Ich lese jede.", thanksIssue: "Sie ist jetzt ein öffentliches Issue auf GitHub, wo du sie verfolgen und einen Screenshot hinzufügen kannst:", another: "Noch eine senden",
    failed: "Das hat nicht geklappt. Versuche es gleich noch einmal oder öffne ein Issue auf GitHub.",
    privacy: "Was du hier schreibst, wird gespeichert, um die Meldung zu bearbeiten, und kann ohne deine Kontaktdaten als öffentliches GitHub-Issue erscheinen.", github: "Lieber GitHub? Öffne dort ein Issue",
  },
  ru: {
    title: "Сообщить об ошибке или оставить отзыв",
    lead: "Что-то не работает, фильтр скрывает не то, или есть идея, как сделать лучше? Напишите здесь. Аккаунт не нужен.",
    kindLabel: "О чём речь?", kinds: { bug: "Ошибка", filter: "Проблема с фильтром", feedback: "Отзыв или предложение" },
    whereLabel: "Где", where: ["Приложение", "Adaptive Filtering", "Сайт", "Фильтр в игре", "Другое"],
    titleLabel: "Краткое описание", titleHint: "Одна строка, например «Reload Alert показывается не в том углу».",
    happened: "Что произошло?", happenedFeedback: "Ваш отзыв или идея", expected: "Чего вы ожидали?", steps: "Шаги, чтобы это повторить",
    aboutTitle: "О вашей системе", aboutHint: "Всё необязательно. Чем больше вы заполните, тем быстрее найдётся ошибка.",
    app: "Версия приложения", data: "Версия данных Adaptive", os: "Система", game: "Версия игры", look: "Фильтр (стиль)", settings: "Настройки Adaptive (Auto или Custom, интенсивность, переключатели)", cls: "Класс / восхождение", level: "Уровень",
    details: "Сведения из приложения", detailsHint: "В приложении кнопка «Report a problem» копирует их за вас. Вставьте сюда и удалите то, чем не хотите делиться.",
    contact: "Контакт (необязательно)", contactHint: "Почта или имя в Discord, если хотите получить ответ. Хранится приватно и нигде не показывается.",
    screenshot: "Есть снимок экрана? После отправки вы получите ссылку, где его можно добавить.",
    send: "Отправить", sending: "Отправка…",
    needTitle: "Сначала напишите краткое описание (не менее 8 символов).", needText: "Напишите, что произошло или что вы хотели бы изменить.", needCheck: "Сначала пройдите проверку на робота.",
    thanksTitle: "Спасибо", thanks: "Ваше сообщение получено. Я читаю каждое.", thanksIssue: "Теперь это публичная задача на GitHub, где можно следить за ней и добавить снимок экрана:", another: "Отправить ещё",
    failed: "Не получилось. Попробуйте ещё раз чуть позже или откройте задачу на GitHub.",
    privacy: "То, что вы пишете здесь, сохраняется для обработки сообщения и может быть опубликовано как публичная задача на GitHub без ваших контактных данных.", github: "Удобнее GitHub? Откройте задачу там",
  },
  ko: {
    title: "버그 신고 또는 피드백 보내기",
    lead: "작동하지 않는 것이 있거나, 필터가 엉뚱한 것을 숨기거나, 더 좋게 만들 아이디어가 있나요? 여기에 알려 주세요. 계정이 필요 없습니다.",
    kindLabel: "어떤 내용인가요?", kinds: { bug: "버그", filter: "필터 문제", feedback: "피드백 또는 제안" },
    whereLabel: "위치", where: ["데스크톱 앱", "Adaptive Filtering", "웹사이트", "게임 내 필터", "기타"],
    titleLabel: "짧은 요약", titleHint: "한 줄로, 예: “Reload Alert가 잘못된 구석에 표시됩니다”.",
    happened: "무슨 일이 있었나요?", happenedFeedback: "피드백 또는 아이디어", expected: "무엇을 기대했나요?", steps: "다시 재현하는 단계",
    aboutTitle: "사용 환경", aboutHint: "모두 선택 사항입니다. 많이 적을수록 버그를 더 빨리 찾을 수 있습니다.",
    app: "앱 버전", data: "Adaptive 데이터 버전", os: "시스템", game: "게임 버전", look: "필터(룩)", settings: "Adaptive 설정(Auto 또는 Custom, 강도, 토글)", cls: "직업 / 전직", level: "레벨",
    details: "앱에서 가져온 정보", detailsHint: "앱의 “Report a problem”이 대신 복사해 줍니다. 여기에 붙여 넣고 공유하고 싶지 않은 내용은 지우세요.",
    contact: "연락처(선택)", contactHint: "답변을 원하면 이메일이나 Discord 이름을 적어 주세요. 비공개로 보관하며 공개되지 않습니다.",
    screenshot: "스크린샷이 있나요? 보낸 뒤 스크린샷을 추가할 수 있는 링크를 받습니다.",
    send: "보내기", sending: "보내는 중…",
    needTitle: "먼저 짧은 요약을 적어 주세요(8자 이상).", needText: "무슨 일이 있었는지, 또는 무엇이 바뀌면 좋을지 적어 주세요.", needCheck: "먼저 로봇 확인을 완료해 주세요.",
    thanksTitle: "감사합니다", thanks: "신고가 접수되었습니다. 모두 읽습니다.", thanksIssue: "이제 GitHub의 공개 이슈가 되었습니다. 진행 상황을 확인하고 스크린샷을 추가할 수 있습니다:", another: "하나 더 보내기",
    failed: "보내지 못했습니다. 잠시 후 다시 시도하거나 GitHub에 이슈를 열어 주세요.",
    privacy: "여기에 적은 내용은 신고 처리를 위해 저장되며, 연락처를 제외하고 GitHub 공개 이슈로 게시될 수 있습니다.", github: "GitHub가 편하다면 그곳에 이슈를 열어 주세요",
  },
};
