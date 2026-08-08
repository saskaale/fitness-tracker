/**
 * Patches non-English locale files: remove phase/impl copy,
 * add privacySummary + privacyPolicyTitle (policy text falls back to EN).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.join(__dirname, "../src/i18n/locales");

const patches = {
  ru: {
    hint: "Опишите, что вы съели. Фото и оценки ИИ появятся позже.",
    privacySummary:
      "Мы обрабатываем сведения, которые вы предоставляете для работы Plate, включая записи о еде и связанный контент. Мы можем передавать информацию третьим лицам, как указано в Политике конфиденциальности ниже.",
    privacyPolicyTitle: "Политика конфиденциальности",
    aboutBody: "Plate помогает записывать приёмы пищи и понимать питание.",
    footerPrivacy: "Аккаунт не нужен. Подробности — в разделе «Конфиденциальность» в Настройках.",
  },
  es: {
    hint: "Describe lo que comiste. El registro por foto y las estimaciones con IA llegan después.",
    privacySummary:
      "Tratamos la información que facilitas para operar Plate, incluidos los registros de comidas y el contenido relacionado. Podemos compartir información con terceros según se describe en la Política de privacidad.",
    privacyPolicyTitle: "Política de privacidad",
    aboutBody: "Plate te ayuda a registrar comidas y entender tu nutrición.",
    footerPrivacy: "No hace falta cuenta. Consulta Privacidad en Ajustes.",
  },
  pt: {
    hint: "Descreve o que comeste. O registo por foto e as estimativas com IA chegam a seguir.",
    privacySummary:
      "Tratamos a informação que forneces para operar o Plate, incluindo registos de refeições e conteúdo relacionado. Podemos partilhar informação com terceiros conforme a Política de Privacidade.",
    privacyPolicyTitle: "Política de Privacidade",
    aboutBody: "O Plate ajuda-te a registar refeições e a perceber a tua nutrição.",
    footerPrivacy: "Não é necessária conta. Vê Privacidade em Definições.",
  },
  de: {
    hint: "Beschreibe, was du gegessen hast. Foto-Logging und KI-Schätzungen folgen.",
    privacySummary:
      "Wir verarbeiten Informationen, die du bereitstellst, um Plate zu betreiben – einschließlich Mahlzeitenprotokollen und zugehöriger Inhalte. Wir können Informationen an Dritte weitergeben, wie in der Datenschutzerklärung beschrieben.",
    privacyPolicyTitle: "Datenschutzerklärung",
    aboutBody: "Plate hilft dir, Mahlzeiten zu erfassen und deine Ernährung zu verstehen.",
    footerPrivacy: "Kein Konto nötig. Details unter Datenschutz in den Einstellungen.",
  },
  fr: {
    hint: "Décrivez ce que vous avez mangé. La photo et les estimations IA arrivent ensuite.",
    privacySummary:
      "Nous traitons les informations que vous fournissez pour faire fonctionner Plate, y compris les journaux de repas et le contenu associé. Nous pouvons partager des informations avec des tiers comme décrit dans la Politique de confidentialité.",
    privacyPolicyTitle: "Politique de confidentialité",
    aboutBody: "Plate vous aide à enregistrer vos repas et comprendre votre nutrition.",
    footerPrivacy: "Aucun compte requis. Voir Confidentialité dans Réglages.",
  },
  it: {
    hint: "Descrivi cosa hai mangiato. Foto e stime IA arriveranno dopo.",
    privacySummary:
      "Trattiamo le informazioni che fornisci per far funzionare Plate, inclusi i diari dei pasti e i contenuti correlati. Possiamo condividere informazioni con terze parti come descritto nell’Informativa sulla privacy.",
    privacyPolicyTitle: "Informativa sulla privacy",
    aboutBody: "Plate ti aiuta a registrare i pasti e capire la tua nutrizione.",
    footerPrivacy: "Nessun account richiesto. Vedi Privacy in Impostazioni.",
  },
  pl: {
    hint: "Opisz, co zjadłeś. Logowanie zdjęciem i szacunki AI pojawią się później.",
    privacySummary:
      "Przetwarzamy informacje, które podajesz, aby działał Plate, w tym zapisy posiłków i powiązane treści. Możemy udostępniać informacje stronom trzecim zgodnie z Polityką prywatności.",
    privacyPolicyTitle: "Polityka prywatności",
    aboutBody: "Plate pomaga zapisywać posiłki i rozumieć odżywianie.",
    footerPrivacy: "Konto nie jest wymagane. Szczegóły w Prywatności w Ustawieniach.",
  },
  nl: {
    hint: "Beschrijf wat je at. Foto-loggen en AI-schattingen volgen later.",
    privacySummary:
      "We verwerken informatie die je verstrekt om Plate te laten werken, inclusief maaltijdlogs en gerelateerde content. We kunnen informatie delen met derden zoals beschreven in het Privacybeleid.",
    privacyPolicyTitle: "Privacybeleid",
    aboutBody: "Plate helpt je maaltijden te loggen en je voeding te begrijpen.",
    footerPrivacy: "Geen account nodig. Zie Privacy in Instellingen.",
  },
  cs: {
    hint: "Popiš, co jsi snědl. Fotologování a odhady AI přijdou později.",
    privacySummary:
      "Zpracováváme informace, které poskytuješ pro provoz Plate, včetně záznamů jídel a souvisejícího obsahu. Informace můžeme sdílet s třetími stranami podle Zásad ochrany osobních údajů.",
    privacyPolicyTitle: "Zásady ochrany osobních údajů",
    aboutBody: "Plate ti pomáhá zapisovat jídla a rozumět výživě.",
    footerPrivacy: "Účet není potřeba. Podrobnosti v Soukromí v Nastavení.",
  },
  sk: {
    hint: "Opíš, čo si zjedol. Fotologovanie a odhady AI prídu neskôr.",
    privacySummary:
      "Spracúvame informácie, ktoré poskytuješ na prevádzku Plate, vrátane záznamov jedál a súvisiaceho obsahu. Informácie môžeme zdieľať s tretími stranami podľa Zásad ochrany súkromia.",
    privacyPolicyTitle: "Zásady ochrany súkromia",
    aboutBody: "Plate ti pomáha zapisovať jedlá a rozumieť výžive.",
    footerPrivacy: "Účet nie je potrebný. Podrobnosti v Súkromí v Nastaveniach.",
  },
  uk: {
    hint: "Опишіть, що ви з’їли. Фото та оцінки ШІ з’являться пізніше.",
    privacySummary:
      "Ми обробляємо інформацію, яку ви надаєте для роботи Plate, зокрема записи про їжу та пов’язаний вміст. Ми можемо передавати інформацію третім сторонам, як описано в Політиці конфіденційності.",
    privacyPolicyTitle: "Політика конфіденційності",
    aboutBody: "Plate допомагає записувати прийоми їжі та розуміти харчування.",
    footerPrivacy: "Обліковий запис не потрібен. Деталі — у Конфіденційності в Налаштуваннях.",
  },
  ro: {
    hint: "Descrie ce ai mâncat. Jurnalul foto și estimările IA vin mai târziu.",
    privacySummary:
      "Prelucrăm informațiile pe care le furnizezi pentru a opera Plate, inclusiv jurnalele de mese și conținutul aferent. Putem partaja informații cu terți conform Politicii de confidențialitate.",
    privacyPolicyTitle: "Politica de confidențialitate",
    aboutBody: "Plate te ajută să afișezi mesele și să înțelegi nutriția.",
    footerPrivacy: "Nu e nevoie de cont. Vezi Confidențialitate în Setări.",
  },
  hu: {
    hint: "Írd le, mit ettél. A fotós naplózás és a MI-becslések később jönnek.",
    privacySummary:
      "Feldolgozzuk az általad megadott információkat a Plate működtetéséhez, beleértve az étkezési naplókat és a kapcsolódó tartalmat. Harmadik felekkel is megoszthatunk adatokat az Adatvédelmi irányelvek szerint.",
    privacyPolicyTitle: "Adatvédelmi irányelvek",
    aboutBody: "A Plate segít naplózni az étkezéseket és megérteni a táplálkozást.",
    footerPrivacy: "Nincs szükség fiókra. Részletek az Adatvédelemben a Beállításokban.",
  },
  sv: {
    hint: "Beskriv vad du åt. Fotologgning och AI-uppskattningar kommer senare.",
    privacySummary:
      "Vi behandlar information du lämnar för att driva Plate, inklusive måltidsloggar och relaterat innehåll. Vi kan dela information med tredje part enligt Integritetspolicyn.",
    privacyPolicyTitle: "Integritetspolicy",
    aboutBody: "Plate hjälper dig logga måltider och förstå din nutrition.",
    footerPrivacy: "Inget konto krävs. Se Integritet under Inställningar.",
  },
  da: {
    hint: "Beskriv hvad du spiste. Fotologning og AI-estimater kommer senere.",
    privacySummary:
      "Vi behandler oplysninger, du giver, for at drive Plate, herunder måltidslogge og relateret indhold. Vi kan dele oplysninger med tredjeparter som beskrevet i Privatlivspolitikken.",
    privacyPolicyTitle: "Privatlivspolitik",
    aboutBody: "Plate hjælper dig med at logge måltider og forstå din ernæring.",
    footerPrivacy: "Ingen konto påkrævet. Se Privatliv under Indstillinger.",
  },
  fi: {
    hint: "Kerro mitä söit. Valokuvakirjaus ja tekoälyarviot tulevat myöhemmin.",
    privacySummary:
      "Käsittelemme Plate-palvelun käyttämiseksi antamiasi tietoja, mukaan lukien ateriakirjaukset ja niihin liittyvä sisältö. Voimme jakaa tietoja kolmansille osapuolille tietosuojakäytännön mukaisesti.",
    privacyPolicyTitle: "Tietosuojakäytäntö",
    aboutBody: "Plate auttaa kirjaamaan aterioita ja ymmärtämään ravitsemusta.",
    footerPrivacy: "Tiliä ei tarvita. Katso Tietosuoja Asetuksissa.",
  },
  nb: {
    hint: "Beskriv hva du spiste. Fotologging og AI-estimater kommer senere.",
    privacySummary:
      "Vi behandler informasjon du oppgir for å drive Plate, inkludert måltidslogger og relatert innhold. Vi kan dele informasjon med tredjeparter som beskrevet i Personvernerklæringen.",
    privacyPolicyTitle: "Personvernerklæring",
    aboutBody: "Plate hjelper deg å logge måltider og forstå ernæringen din.",
    footerPrivacy: "Ingen konto nødvendig. Se Personvern under Innstillinger.",
  },
  el: {
    hint: "Περίγραψε τι έφαγες. Η καταγραφή με φωτογραφία και οι εκτιμήσεις AI έρχονται μετά.",
    privacySummary:
      "Επεξεργαζόμαστε πληροφορίες που παρέχεις για τη λειτουργία του Plate, συμπεριλαμβανομένων καταγραφών γευμάτων και σχετικού περιεχομένου. Μπορούμε να κοινοποιούμε πληροφορίες σε τρίτους όπως περιγράφεται στην Πολιτική Απορρήτου.",
    privacyPolicyTitle: "Πολιτική Απορρήτου",
    aboutBody: "Το Plate σε βοηθά να καταγράφεις γεύματα και να κατανοείς τη διατροφή σου.",
    footerPrivacy: "Δεν απαιτείται λογαριασμός. Δες Απόρρητο στις Ρυθμίσεις.",
  },
  bg: {
    hint: "Опиши какво си ял. Запис със снимка и AI оценки идват по-късно.",
    privacySummary:
      "Обработваме информацията, която предоставяш, за да работи Plate, включително дневници на хранения и свързано съдържание. Можем да споделяме информация с трети страни съгласно Политиката за поверителност.",
    privacyPolicyTitle: "Политика за поверителност",
    aboutBody: "Plate ти помага да записваш хранения и да разбираш храненето си.",
    footerPrivacy: "Не е нужен акаунт. Виж Поверителност в Настройки.",
  },
  hr: {
    hint: "Opiši što si jeo. Fotologiranje i AI procjene stižu kasnije.",
    privacySummary:
      "Obrađujemo podatke koje daješ radi rada Platea, uključujući zapise obroka i povezani sadržaj. Podatke možemo dijeliti s trećim stranama kako je opisano u Pravilima privatnosti.",
    privacyPolicyTitle: "Pravila privatnosti",
    aboutBody: "Plate ti pomaže bilježiti obroke i razumjeti prehranu.",
    footerPrivacy: "Račun nije potreban. Pogledaj Privatnost u Postavkama.",
  },
  sl: {
    hint: "Opiši, kaj si jedel. Fotobeležnje in ocene UI pridejo pozneje.",
    privacySummary:
      "Obdelujemo podatke, ki jih posreduješ za delovanje Plate, vključno z zapisi obrokov in povezano vsebino. Podatke lahko delimo s tretjimi osebami, kot je opisano v Pravilniku o zasebnosti.",
    privacyPolicyTitle: "Pravilnik o zasebnosti",
    aboutBody: "Plate ti pomaga beležiti obroke in razumeti prehrano.",
    footerPrivacy: "Račun ni potreben. Glej Zasebnost v Nastavitvah.",
  },
  lt: {
    hint: "Aprašyk, ką suvalgei. Nuotraukų žurnalas ir DI įvertinimai bus vėliau.",
    privacySummary:
      "Tvarkome informaciją, kurią pateiki Plate veikimui, įskaitant valgių įrašus ir susijusį turinį. Informaciją galime dalytis su trečiosiomis šalimis, kaip aprašyta Privatumo politikoje.",
    privacyPolicyTitle: "Privatumo politika",
    aboutBody: "Plate padeda fiksuoti valgius ir suprasti mitybą.",
    footerPrivacy: "Paskyros nereikia. Žr. Privatumą Nustatymuose.",
  },
  lv: {
    hint: "Apraksti, ko apēdi. Foto žurnāls un MI novērtējumi nāks vēlāk.",
    privacySummary:
      "Mēs apstrādājam informāciju, ko sniedz Plate darbībai, tostarp ēdienreižu žurnālus un saistīto saturu. Informāciju varam kopīgot ar trešajām pusēm saskaņā ar Privātuma politiku.",
    privacyPolicyTitle: "Privātuma politika",
    aboutBody: "Plate palīdz reģistrēt ēdienreizes un saprast uzturu.",
    footerPrivacy: "Konts nav nepieciešams. Skat Privātumu Iestatījumos.",
  },
  et: {
    hint: "Kirjelda, mida sõid. Fotopäevik ja AI hinnangud tulevad hiljem.",
    privacySummary:
      "Töötleme teavet, mille annad Plate toimimiseks, sealhulgas söögikordade logisid ja seotud sisu. Võime jagada teavet kolmandate osapooltega vastavalt Privaatsuspoliitikale.",
    privacyPolicyTitle: "Privaatsuspoliitika",
    aboutBody: "Plate aitab logida söögikordi ja mõista toitumist.",
    footerPrivacy: "Kontot pole vaja. Vaata Privaatsust Seadetes.",
  },
  hi: {
    hint: "बताएँ आपने क्या खाया। फ़ोटो लॉगिंग और AI अनुमान आगे आएँगे।",
    privacySummary:
      "हम Plate चलाने के लिए आपके द्वारा दी गई जानकारी संसाधित करते हैं, जिसमें भोजन लॉग और संबंधित सामग्री शामिल है। हम गोपनीयता नीति के अनुसार तीसरे पक्षों के साथ जानकारी साझा कर सकते हैं।",
    privacyPolicyTitle: "गोपनीयता नीति",
    aboutBody: "Plate भोजन लॉग करने और पोषण समझने में मदद करता है।",
    footerPrivacy: "खाते की ज़रूरत नहीं। सेटिंग्स में गोपनीयता देखें।",
  },
};

function patchFile(code, p) {
  const file = path.join(localesDir, `${code}.ts`);
  let src = fs.readFileSync(file, "utf8");

  src = src.replace(/hint:\s*"[^"]*",/, `hint: ${JSON.stringify(p.hint)},`);

  // Replace privacyBody block (may be multiline) with privacySummary + privacyPolicyTitle
  src = src.replace(
    /privacyBody:\s*\n?\s*"[^"]*",?\s*\n\s*aboutBody:\s*"[^"]*",/,
    `privacySummary: ${JSON.stringify(p.privacySummary)},\n    privacyPolicyTitle: ${JSON.stringify(p.privacyPolicyTitle)},\n    aboutBody: ${JSON.stringify(p.aboutBody)},`,
  );

  // Also handle single-line privacyBody
  src = src.replace(
    /privacyBody:\s*"[^"]*",\s*\n\s*aboutBody:\s*"[^"]*",/,
    `privacySummary: ${JSON.stringify(p.privacySummary)},\n    privacyPolicyTitle: ${JSON.stringify(p.privacyPolicyTitle)},\n    aboutBody: ${JSON.stringify(p.aboutBody)},`,
  );

  src = src.replace(
    /footerPrivacy:\s*"[^"]*",/,
    `footerPrivacy: ${JSON.stringify(p.footerPrivacy)},`,
  );

  if (src.includes("privacyBody")) {
    console.warn(`WARN: privacyBody still present in ${code}`);
  }
  fs.writeFileSync(file, src);
  console.log("patched", code);
}

for (const [code, p] of Object.entries(patches)) {
  patchFile(code, p);
}
