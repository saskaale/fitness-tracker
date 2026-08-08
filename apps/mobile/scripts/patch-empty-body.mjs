import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/i18n/locales");

const bodies = {
  en: "Tap + to add a meal by text. Photo logging is coming soon.",
  ru: "Нажмите +, чтобы добавить приём пищи текстом. Запись по фото скоро появится.",
  es: "Toca + para añadir una comida con texto. El registro por foto llegará pronto.",
  pt: "Toca + para adicionar uma refeição com texto. O registo por foto chega em breve.",
  de: "Tippe +, um eine Mahlzeit per Text hinzuzufügen. Foto-Logging kommt bald.",
  fr: "Appuyez sur + pour ajouter un repas en texte. Le journal photo arrive bientôt.",
  it: "Tocca + per aggiungere un pasto con testo. Il diario foto arriverà presto.",
  pl: "Dotknij +, aby dodać posiłek tekstem. Logowanie zdjęciem wkrótce.",
  nl: "Tik op + om een maaltijd met tekst toe te voegen. Fotologgen komt eraan.",
  cs: "Klepni na +, a přidej jídlo textem. Fotologování brzy přijde.",
  sk: "Klepni na +, a pridaj jedlo textom. Fotologovanie čoskoro príde.",
  uk: "Натисніть +, щоб додати прийом їжі текстом. Запис за фото незабаром.",
  ro: "Atinge + pentru a adăuga o masă cu text. Jurnalul foto vine curând.",
  hu: "Koppints a + gombra szöveges étkezéshez. A fotós naplózás hamarosan jön.",
  sv: "Tryck + för att lägga till en måltid med text. Fotologgning kommer snart.",
  da: "Tryk + for at tilføje et måltid med tekst. Fotologning kommer snart.",
  fi: "Napauta + lisätäksesi aterian tekstillä. Valokuvakirjaus on tulossa.",
  nb: "Trykk + for å legge til et måltid med tekst. Fotologging kommer snart.",
  el: "Πάτα + για να προσθέσεις γεύμα με κείμενο. Η καταγραφή με φωτογραφία έρχεται σύντομα.",
  bg: "Докосни +, за да добавиш хранене с текст. Записът със снимка идва скоро.",
  hr: "Dodirni + za dodavanje obroka tekstom. Fotologiranje uskoro stiže.",
  sl: "Tapni +, da dodaš obrok z besedilom. Fotobeleženje prihaja kmalu.",
  lt: "Paliesk +, kad pridėtum valgį tekstu. Nuotraukų žurnalas netrukus.",
  lv: "Pieskaries +, lai pievienotu ēdienreizi ar tekstu. Foto žurnāls drīzumā.",
  et: "Puuduta +, et lisada söögikord tekstiga. Fotopäevik on peagi tulemas.",
  hi: "+ टैप करके टेक्स्ट से भोजन जोड़ें। फ़ोटो लॉगिंग जल्द आ रही है।",
};

for (const [code, text] of Object.entries(bodies)) {
  const file = path.join(dir, `${code}.ts`);
  let s = fs.readFileSync(file, "utf8");
  s = s.replace(/emptyBody:\s*"[^"]*"/, `emptyBody: ${JSON.stringify(text)}`);
  fs.writeFileSync(file, s);
  console.log("patched", code);
}
