#!/usr/bin/env python3
"""Make Portuguese and Spanish words agree with the masculine Pāli terms they describe.

"Conciencia/consciência" became the masculine "citta" in the whole corpus, but many adjectives
stayed feminine ("un citta disociada"). The corpus uses citta, jhāna, javana, rūpa and cetasika
as masculine nouns; the few passages with a feminine article follow the rest.

    python3 scripts/apply_term_agreement.py            # show the changes
    python3 scripts/apply_term_agreement.py --apply    # write them
"""
import re
import sys

from apply_pali_spelling import run_over_corpus, writing_requested

NOUN = r"(?:cittas?|jhānas?|javanas?|cetasikas?)"
# Words that may stand between the noun and the adjective and do not show gender.
NEUTRAL = (r"(?:a?kusalas?|perjudicial(?:es)?|saludables?|hábil|funcional(?:es)?|funcionais|mental(?:es)?|visual(?:es)?|corporal(?:es)?"
           r"|resultantes?|inmaterial(?:es)?|restantes|final|únic[ao]s?)")
# Adjectives found next to these nouns, without their ending.
ADJECTIVE = {
    "es": (r"disociad|asociad|pasad|futur|auditiv|olfativ|gustativ|supramundan|mundan|insan|intern|extern"
           r"|inoficios|beneficios|innhabilidos|impulsiv|sucesiv|mencionad|incluid|basad|indeterminad|limitad"
           r"|condicionad|expandid|concentrad|liberad|receptiv|receptor|productor|llamad|cultivad|ajen"
           r"|respectiv|vinculad|desconectad|situad|cercan|alcanzad|hermos|conocid|meritori|instigad|adecuad"
           r"|establecid|exaltad|jubilos|dedicad|apoyad|surgid|nacid|cualificad|especificad|dotad|distinguid"
           r"|desprovist|mezclad|elevad|mism|rápid|acompañad"),
    "pt": (r"associad|acompanhad|supramundan|mundan|indeterminad|pacificad|limitad|futur|rígid|devot|eret|tomad"
           r"|envergonhad|concentrad|intermediári|obtid|despert|chamad"),
}
# "el citta está asociada con" → "asociado": the citta is the subject, not part of "surgido por el citta".
PREDICATE = re.compile(
    r"(?<!por )(?<!con )(?<!com )\b((?:el|o|este|ese|esse|aquel|aquele|su|seu|cuyo|cujo|esa mismo|ese mismo) citta"
    r" (?:es|está|se vuelve|torna-se|foi|fue|é)(?: no| não| muy| muito)?) "
    r"((?:(?:surgid|acompañad|acompanhad|instigad|seguid|disociad|asociad|associad|comprendid|resuelt|agitad|exclusiv|llamad"
    r"|unificad|concentrad|unifocad|inclinad|límpid|dividid|sustentad|poderos|infinit|pur)a(?:,? (?:y |e )?)?)+)(?=\W|$)", re.I)
DETERMINER = {
    "es": {"ninguna otra": "ningún otro", "muchas otras": "muchos otros", "las otras": "los otros",
           "la otra": "el otro", "la gran": "el gran", "otra": "otro", "otras": "otros", "una": "un", "unas": "unos", "la": "el", "las": "los"},
    "pt": {"uma": "um", "a": "o", "as": "os", "nas": "nos", "da": "do", "desta": "deste", "esta": "este",
           "nenhuma outra": "nenhum outro", "na": "no", "às": "aos"},
}
# The head of "X del jhāna/citta ADJ" is the feminine X, not the Pāli noun.
FEMININE_HEAD = re.compile(
    r"(?:paññā|vedanā|fijación|continuidad|mentes|saññā|pīti|entrada|base|esfera|forma|infinitud|materia|matéria)"
    r" (?:de|del|do|dos|de los|de las)(?: \w+){0,2} $", re.I)

PHRASES = {
    "es": [("todas los", "todos los"), ("Todas los", "Todos los"), ("todos las", "todas las"), ("Todos las", "Todas las"),
           ("y un conciencias", "y una conciencias"), ("los Kilesas son", "las kilesas son"),
           ("la mero citta está incluida", "el mero citta está incluido"), ("esa mismo", "ese mismo"), ("esta mismo", "este mismo"), ("de la mismo", "del mismo"), ("la mismo", "el mismo"),
           ("ese misma pīti", "esa misma pīti"), ("esa primer", "ese primer"), ("está resuelto, o está resuelta", "está resuelto, o está resuelto"),
           ("de el citta", "del citta"), ("de el gran citta", "del gran citta"),
           ("de el primer citta", "del primer citta"), ("a el primer citta", "al primer citta"), ("citta innhabilidoso", "citta inhábil"),
           ("la primer citta", "el primer citta"), ("citta basado en él la que ve", "citta basado en él el que ve"),
           ("quedando así el citta especificada", "quedando así el citta especificado"),
           ("realidades mentales y físicos", "realidades mentales y físicas"),
           ("este saññā", "esta saññā"), ("el vedanā-khandha", "la vedanā-khandha"),
           ("el saññā-khandha", "la saññā-khandha"), ("el paññā", "la paññā"),
           ("más elevado que la paññā desarrollado al", "más elevado que la paññā desarrollada al"),
           ("o la paññā desarrollado en", "o la paññā desarrollada en"),
           ("Samādhi, desarrollada en", "Samādhi, desarrollado en"),
           ("una rūpa", "un rūpa"), ("Una rūpa", "Un rūpa"), ("La rūpa", "El rūpa"), ("Las rūpas", "Los rūpas"),
           ("las rūpas", "los rūpas"), ("de la rūpa", "del rūpa"), ("la rūpa", "el rūpa"), ("esta rūpa", "este rūpa"),
           ("ninguna otra rūpa", "ningún otro rūpa"), ("Los rūpas que se han desvanecido son reemplazadas por otras nuevas",
           "Los rūpas que se han desvanecido son reemplazados por otros nuevos"),
           ("Los rūpas que se han desvanecido son reemplazadas por nuevas rūpas",
            "Los rūpas que se han desvanecido son reemplazados por nuevos rūpas"),
           ("distintas rūpas impermanentes", "distintos rūpas impermanentes"),
           ("precisamente aquellas que surgen inmediatamente después de la advertencia",
            "precisamente aquellos que surgen inmediatamente después de la advertencia")],
    "pt": [("todos as", "todas as"), ("Todos as", "Todas as"), ("exceto o consciência", "exceto a consciência"),
           ("como o consciência", "como a consciência"), ("inclui o consciência", "inclui a consciência"),
           ("Esse saññā", "Essa saññā"), ("o vedanā-khandha", "a vedanā-khandha"), ("o saññā", "a saññā"),
           ("os realidades", "as realidades"),
           ("todas as javanas", "todos os javanas"), ("a javana torna-se prejudicial", "o javana torna-se prejudicial"),
           ("Essa mesma javana", "Esse mesmo javana"),
           ("para os livres de cobiça, é chamada de funcional", "para os livres de cobiça, é chamado de funcional"),
           ("uma javana equânime surge partindo de um estado equânime, acompanhada",
            "um javana equânime surge partindo de um estado equânime, acompanhado"),
           ("primeira jhāna", "primeiro jhāna"), ("segunda jhāna", "segundo jhāna"), ("terceira jhāna", "terceiro jhāna"),
           ("quarta jhāna", "quarto jhāna"), ("da primeiro jhāna", "do primeiro jhāna"),
           ("da segundo jhāna", "do segundo jhāna"), ("da terceiro jhāna", "do terceiro jhāna"),
           ("da quarto jhāna", "do quarto jhāna"), ("na segundo jhāna", "no segundo jhāna"),
           ("a segundo jhāna", "o segundo jhāna"), ("a primeiro jhāna dele estaria perdida", "o primeiro jhāna dele estaria perdido"),
           ("a primeiro jhāna", "o primeiro jhāna"), ("da segunda e terceiro jhānas", "do segundo e do terceiro jhānas"),
           ("às jhānas de acesso, etc., a primeira e a segundo jhānas são de fato sutis; mas",
            "aos jhānas de acesso, etc., o primeiro e o segundo jhānas são de fato sutis; mas"),
           ("às jhānas de acesso, etc., a primeira e o segundo jhānas são de fato sutis; mas",
            "aos jhānas de acesso, etc., o primeiro e o segundo jhānas são de fato sutis; mas"),
           ("apenas esta quarto jhāna", "apenas este quarto jhāna"),
           ("diz-se que são 'grosseiras'. E essa grosseria", "diz-se que são 'grosseiros'. E essa grosseria"),
           ("a jhāna seria suscetível", "o jhāna seria suscetível"), ("da jhāna-citta", "do jhāna-citta"),
           ("As rūpas que se desfizeram são substituídas por novas e", "Os rūpas que se desfizeram são substituídos por novos e"),
           ("As rūpas que se desfizeram são substituídas por novas rūpas", "Os rūpas que se desfizeram são substituídos por novos rūpas"),
           ("produzem as rūpas", "produzem os rūpas"), ("que as rūpas", "que os rūpas"), ("uma rūpa", "um rūpa"),
           ("Uma rūpa", "Um rūpa"), ("A rūpa", "O rūpa"), ("a rūpa não", "o rūpa não"), ("é a rūpa", "é o rūpa"),
           ("da rūpa", "do rūpa"), ("nenhuma outra rūpa", "nenhum outro rūpa"), ("apenas esta rūpa", "apenas este rūpa"),
           ("desta rūpa", "deste rūpa"), ("aparece e que, além dela, nenhum outro rūpa", "aparece e que, além dele, nenhum outro rūpa"),
           ("compreendidas os cittas", "compreendidos os cittas"),
           ("citta estar voltada para", "citta estar voltado para"), ("citta não ser gananciosa", "citta não ser ganancioso")],
}


def masculine(word: str) -> str:
    """"disociada" → "disociado"; "receptoras" → "receptores"."""
    stem, plural = (word[:-2], "s") if word.endswith("s") else (word[:-1], "")
    if stem.endswith("tor"):
        return stem + ("es" if plural else "")
    return stem + "o" + plural


def _adjective(lang: str) -> str:
    return rf"(?:{ADJECTIVE[lang]})as?"


def _group(lang: str) -> re.Pattern:
    """A Pāli noun, what may follow it, and the feminine adjectives to correct."""
    adjective = _adjective(lang)
    return re.compile(
        rf"\b({NOUN}(?: \([^)]*\))?(?: del? (?:primer|primeiro|segundo|tercer|terceiro|cuarto|quarto|quinto) jhāna)?"
        rf"(?: {NEUTRAL}| (?:{ADJECTIVE[lang]})os?| extremamente| excessivamente| interiormente| internamente"
        rf"| imediatamente| totalmente| devidamente| especialmente| inflexivelmente)*)"
        rf" ({adjective}(?:,? (?:(?:y|e|o|ou|y no|e não) )?{adjective})*)(?![\w,]*mente\b)(?=\W|$)")


GROUP = {lang: _group(lang) for lang in ADJECTIVE}


def agree(text: str, lang: str) -> str:
    def fix(m: re.Match) -> str:
        if FEMININE_HEAD.search(text[:m.start()]) and not re.match(r"cittas? (?:audit|olfat|gustat|resultantes)", m.group(0)):
            return m.group(0)
        return m[1] + " " + re.sub(_adjective(lang), lambda a: masculine(a.group(0)), m[2])

    before = None
    while before != text:
        before = text
        text = GROUP[lang].sub(fix, text)
    text = PREDICATE.sub(lambda m: m[1] + " " + re.sub(r"a(?=\W|$)", "o", m[2]), text)
    words = DETERMINER[lang]
    nouns = r"(?:cittas?|javanas?|jhānas?)" if lang == "es" else r"(?:cittas|javanas?|jhānas)"
    text = re.sub(rf"\b({'|'.join(words)})( (?:restantes )?{nouns})(?![\w-])",
                  # In Portuguese "a citta", "a javanas" have the preposition, not the article.
                  lambda m: m[0] if (m[1] == "a" and m[2].endswith("s")) else
                  (words[m[1].lower()].capitalize() if m[1][0].isupper() else words[m[1]]) + m[2],
                  text, flags=re.I)
    for wrong, right in PHRASES[lang]:
        if wrong in text:
            text = re.sub(rf"(?<!\w){re.escape(wrong)}(?!\w)", lambda _, right=right: right, text)
    return text


if __name__ == "__main__":
    sys.exit(run_over_corpus(lambda text, lang, seg: agree(text, lang), writing_requested()))
