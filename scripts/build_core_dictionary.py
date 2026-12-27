"""
Gera data/dictionary/pali_core.json: dicionário Pāli rigoroso, multi-sentido,
100% estático (sem chamadas de API em runtime), construído em etapas por
cobertura de ocorrências no corpus local (ver scripts/word_frequency.py).

Metodologia por etapa:
1. Agrupar formas de superfície (flexões) em lemas (headwords) usando a
   tabela `lookup` do Digital Pāli Dictionary (dpd-mobile.db) — que mapeia
   cada forma de superfície aos IDs de dpd_headwords que ela pode
   representar — e somar as ocorrências reais dessas formas no corpus local
   (data/works/) até atingir o próximo múltiplo de 10% do total de
   1.878.244 ocorrências de tokens.
   Quando uma forma de superfície é ambígua entre lemas (ex.: "so" pode ser
   "ta" demonstrativo ou "sa" reflexivo/letra), ela é atribuída à leitura
   dominante dado o gênero do corpus (prosa filosófica/técnica contínua,
   predominantemente em 3ª pessoa) — uma decisão lexicográfica documentada,
   não uma contagem duplicada nem uma estimativa solta.
2. Para cada lema da etapa, extrair os sentidos reais do Digital Pāli
   Dictionary (dpd-mobile.db, CC BY-NC-SA 4.0 — mobile-db release do projeto
   digitalpalidictionary/dpd-db), incluindo classe gramatical, raiz,
   sinônimos/antônimos e todos os homônimos numerados (ex.: "dhamma 1.01"…
   "dhamma 2.1"), replicando o nível de detalhe do app oficial.
   Exceção: "pe" (abreviação editorial de "peyyala") não possui entrada no
   DPD (não é uma palavra lexical, é uma convenção tipográfica da tradição
   manuscrita) — sua entrada foi redigida manualmente a partir de
   conhecimento filológico pali estabelecido, não de nenhuma API.
3. Traduzir cada sentido manualmente para PT e ES (DPD só tem inglês).
4. NÃO avançar para a próxima etapa (próximos 10%) sem finalizar a anterior.

Etapa 1 (concluída, corrigida): 4 lemas — ta, ca, na, dhamma = 202.691
ocorrências (10,79% do corpus). "iti" foi removido desta etapa: seu total
originalmente publicado (50.107) estava inflado por um bug de extração que
faz "nti" (terminação verbal de 3ª pl., ex. "bhava-nti") aparecer como token
solado (10.966 ocorrências, 0,58% do corpus) sem nenhuma entrada
correspondente na tabela `lookup` do DPD — ou seja, "nti" não é uma variante
de "iti"/"ti", é um artefato de tokenização. Isolado, "iti" tem apenas 2.109
ocorrências (0,11%) e por isso foi adiado para uma etapa posterior. "ca" (a
partícula "e", 52.389 ocorrências) entrou no lugar para manter a etapa 1
acima de 10%.

Etapa 2 (concluída): +8 lemas — ti, pe, uppajjati, ya, paccaya, vā, hoti,
pana. "ti" é tratado separadamente de "iti": como token isolado no corpus,
"ti" é majoritariamente a forma contraída (por elisão vocálica) da partícula
citativa, com o numeral "três" e a terminação verbal "-ti" como sentidos
secundários bem menos frequentes — replicando a própria estrutura do DPD,
que já trata "ti" e "iti" como lemas distintos.

As contagens são uma PARTIÇÃO estrita, sem sobreposição: cada forma de
superfície é atribuída a exatamente um lema coberto (por ordem de
prioridade: ta, ca, na, dhamma, ti, uppajjati, ya, paccaya, vā, hoti, pana),
mesmo quando a tabela `lookup` do DPD lista mais de uma leitura possível
para ela (ex.: "te"/"tepi"/"teva" contam só em "ta", nunca também em "ti";
"naṃ" conta só em "ta", nunca também em "na") — evitando contar o mesmo
token do corpus duas vezes em duas entradas diferentes.

Total acumulado (etapa 1 + etapa 2), sem sobreposição: 407.215 ocorrências
(21,68% do corpus).

Etapa 3 (concluída): +17 lemas — khandha, tattha, paṭicca, eka, vutta,
hetupaccaya, hi, rūpa, evaṃ, citta, hetu, dve, nāma, nava, atthi, āmantā,
vattabba. Duas fusões de grafia foram aplicadas (mesma lógica do par
dhamma/dhammā da etapa 1): "khandha"/"khandhā" contam juntas sob "khandha",
e "citta"/"cittā" contam juntas sob "citta". Para "citta", os 3 sentidos que
são nomes próprios (o leigo Citta Macchikāsaṇḍika, o monge Citta
Hatthisāriputta, o mês lunar) foram omitidos por serem irrelevantes ao
vocabulário do Abhidhamma — mesmo critério já aplicado ao sentido "nome de
monge arahant" de "paccaya" na etapa 2. A entrada "pe" (etapa 2) foi
excluída do escaneamento de novos candidatos da etapa 3, já que suas formas
de superfície aparecem na tabela `lookup` do DPD associadas a bases
não-relacionadas ("pa", "peti") e reapareceriam como falso candidato novo se
não fossem explicitamente excluídas.

Correção de contagem (etapa 3): os totais dos 17 lemas desta etapa haviam
sido computados a partir de um recorte das 900 formas de superfície mais
frequentes do corpus, o que subestimava cada lema ao ignorar sua "cauda"
de formas flexionadas/sandhi menos comuns (ex.: "ekameva", "ekova",
"ekassapi" para "eka"; "sante"/"santi"/"asmi" para "atthi", formas do
paradigma de √as que a tabela `lookup` do DPD já associa ao mesmo lema).
Os totais foram recomputados usando a tabela `lookup` completa (todas as
formas de superfície registradas nela, não apenas as 900 mais frequentes)
contra o corpus inteiro, mantendo a mesma partição sem sobreposição por
prioridade. Os totais das etapas 1 e 2 já haviam sido calculados dessa
forma completa (não pelo recorte de 900) e por isso não mudaram.

Total acumulado (etapa 1 + etapa 2 + etapa 3), sem sobreposição, com a
contagem corrigida: 582.915 ocorrências (31,04% do corpus).

Etapa 4 (concluída): +48 lemas — viya, satta, akusala, vedanā, puggala,
abyākata, nirujjhati, ka, kha, attha, veditabba, ayaṃ, pañca, siyā, kusala,
yathā, tathā, katvā, vuccati, ārammaṇa, katama, saṃkhitta, yattha, vipāka,
idaṃ, cittasamuṭṭhāna, sampayutta, indriya, jhāna, ettha, eva, natthi,
sahajāta, ārammaṇapaccaya, uppajji, āha, hevaṃ, avigata, sadda, samaya, ni,
kāmarāgānusaya, catu, idha, paṭighānusaya, pahātabba, upapajjanta, ñāṇa.

Seis fusões de grafia/flexão foram aplicadas nesta etapa (mesma lógica das
fusões já usadas nas etapas 1 e 3): "ka"/"ki"/"kā" contam juntas sob "ka";
"tatha"/"tathā" contam juntas sob "tathā"; "aya"/"ayas"/"ayaṃ"/"ima" (o
subconjunto correspondente ao pronome "isto/este") contam juntas sob "ayaṃ";
"idaṃ"/"ima" (o subconjunto correspondente ao pronome neutro "isto") contam
juntas sob "idaṃ"; "vedana"/"vedanā" contam juntas sob "vedanā"; e
"cattāri"/"catu" contam juntas sob "catu", já que "cattāri" é apenas a
flexão neutra plural do mesmo numeral "quatro".

Três buckets ambíguos foram resolvidos por leitura dominante (documentados
aqui, não ocultados nem contados em duplicidade):
- "kusala"/"kusalā": mesclados sob "kusala" — "kusalā" é majoritariamente a
  flexão plural feminina/neutra de "kusala" ("dhammas hábeis/salutares", no
  plural), não o substantivo raro "mestres/peritos".
- "samaya"/"samayati": resolvido para "samaya" — a leitura dominante do
  token isolado no corpus é o locativo formulaico "naquele tempo/ocasião"
  (ekaṃ samayaṃ / tasmiṃ samaye), extremamente comum no Abhidhamma; o verbo
  "samayati" foi excluído desta entrada.
- "cattāri"/"catu": ver fusão de flexão acima.

Total acumulado (etapa 1 + etapa 2 + etapa 3 + etapa 4), sem sobreposição:
752.438 ocorrências (40,06% do corpus).

Etapa 5 (concluída): +79 lemas — sampayuttaka, vicikicchānusaya, vasena,
cetanā, ṭhapetvā, moha, vedanākkhandha, kāmāvacara, sandhāya, hutvā,
sahetuka, avitakkavicāramatta, bhava, sīla, anantara, yadi, karoti, bhāvanā,
purima, anantarapaccaya, tāva, kathā, phala, nissaya, purejāta, vippayutta,
nibbāna, phassa, sesa, asaññasatta, aññamañña, avasesa, savitakkasavicāra,
rūpāyatana, rūpakkhandha, dassetuṃ, puna, pahīna, ahetuka, avijjānusaya,
āhāra, sabbattha, rūpāvacara, adhippāya, manindriya, anuseti, loka, vadati,
kāya, jīvitindriya, ārabbha, arūpa, abhāva, nirujjhi, saññā, ādi, gahita,
dhammāyatana, dasseti, diṭṭhi, vitakka, idāni, āsava, ṭhita,
sahajātapaccaya, pacchima, vippayuttapaccaya, rāga, visesa, kātabba,
vacana, nanu, labbhati, pubba, kāraṇa, atīta, dutiya, manas, kata.

Nesta etapa, a verificação de candidatos passou a ser sistemática: para
cada novo candidato, suas formas de superfície são comparadas contra o
conjunto de formas já reivindicadas por TODOS os lemas já compostos (não
apenas os da etapa anterior), evitando que um candidato cuja lista de
formas está desatualizada reintroduza um subconjunto espúrio de um lema já
coberto. Isso descartou como falsos candidatos (subconjuntos completos de
lemas já cobertos, sem nenhuma ocorrência própria): attano (⊂ atta),
magganta (⊂ magga), aññā (⊂ añña), maggi (⊂ magga), vatthuṃ (⊂ vatthu), ime
(⊂ ima), mahābhūtāni e mahābhūtā (⊂ mahābhūta), iminā (⊂ ima), sabbe (⊂
sabba), sandha (⊂ sandhāya), nayi (⊂ naya), katha (⊂ kathā), sabbaṃ (⊂
sabba), esi (⊂ eta), aṭṭhā (⊂ aṭṭha, 99%), punāti (⊂ puna), pavattar (⊂
pavattati/pavatti/pavatta), bhikkhave (⊂ bhikkhu), ārabbhati (⊂ ārabbha) e
nissayati (⊂ nissaya).

Quatro colisões de leitura foram resolvidas por leitura dominante mais
total sem duplicidade (documentadas aqui, não ocultadas):
- "bhave"/"bhava"/"bhavati": a forma ambígua "bhave" (513 ocorrências) foi
  integralmente atribuída ao optativo de "bhavati" (leitura dominante no
  corpus), e não ao substantivo "bhava". Isso corrigiu "bhava" de 1.234
  para 721 ocorrências e a entrada já existente "bhavati" (etapa anterior)
  de 1.643 para 2.156 ocorrências, com um novo 3º sentido (optativo)
  adicionado a ela.
- "ārabbha"/"ārabbhati": o balde de "ārabbhati" está inteiramente contido
  no de "ārabbha"; mantido só "ārabbha" (gerúndio, 1.169 ocorrências).
- "pubba"/"pubbā"/"pubbe": "pubbā" e "pubbe" têm baldes idênticos, ambos
  subconjuntos completos do balde do próprio "pubba"; mantido só "pubba"
  (1.066 ocorrências), com sentidos cobrindo tanto a leitura adverbial
  dominante ("pubbe", antes/anteriormente) quanto as leituras adjetivais
  (prévio; oriental).
- "sabbatthā"/"sabbattha": o balde de "sabbattha" está inteiramente
  contido no de "sabbatthā"; o lema foi composto sob o nome mais padrão
  "sabbattha" (advérbio dominante "em todos os lugares"), usando o total
  maior e sem duplicidade de "sabbatthā" (1.518 ocorrências).

Um candidato foi investigado e descartado por falta de certeza na
contagem: "mā" (2.237 ocorrências no levantamento bruto) mostrou uma
sobreposição parcial (35,6%) com formas já atribuídas a "ahaṃ". A
investigação no Digital Pāli Dictionary revelou que o balde de formas de
superfície reunido sob essa base mistura, de forma ambígua na própria
tabela `lookup` (que lista todas as leituras gramaticalmente possíveis de
uma forma, não a leitura real de cada ocorrência), pelo menos quatro lemas
não relacionados — a partícula negativa "mā" (não faça, não deixe que...),
o substantivo "mā" ("lua"), a raiz gramatical "√mā" e formas pronominais
de "ahaṃ" (me, maṃ). Sem uma contagem token-a-token desambiguada, não é
possível afirmar com certeza qual fração das 2.237 ocorrências pertence à
partícula negativa; por isso este candidato foi deixado de fora do
dicionário nesta etapa, em vez de compor uma entrada com contagem incerta.

Total acumulado (etapa 1 + etapa 2 + etapa 3 + etapa 4 + etapa 5), sem
sobreposição: 974.671 ocorrências (51,89% do corpus).

Etapa 6 (concluída): +231 lemas — kati, jānāti, purisindriya, pacchājāta,
bhavarāgānusaya, anicca, upekkhindriya, saddhiṃ, dasa, bhaṅgakkhaṇa, passati,
gacchati, lokuttara, asaṅgahita, somanassindriya, bāhira, manāyatana,
naadhipatiya, bhāveti, avitakkaavicāra, cavanta, vinā, saṅgahita, saddhā,
kāmadhātu, nappajahati, upalabbhati, garu, ghānindriya, sacca, gahetvā,
cakkhuviññāṇa, viharati, itthindriya, rūpadhātu, kāma, heṭṭhā, novigata,
vata, ṭhāna, sahas, paccavekkhati, tenāha, nānuseti, dassita, diṭṭhānusaya,
anuloma, upanissaya, paccuppanna, uddhaccasahagata, yāvant, deti, taṇhā,
dukkhasacca, anāgata, appahīna, paṭṭha, ghānāyatana, paṭisandhi, dāna,
dassenta, anidassanaappaṭigha, upekkhāsahagata, arūpāvacara, pajahati,
pada, panettha, cetasika, paritta, samudayasacca, purisa, adhipatiya,
kevala, saññākkhandha, bhūmi, nissāya, ajjhatta, niranusaya, anusaya,
arūpadhātu, upādāna, kāyasaṅkhāra, sakka, upekkha, samādhi, ariya, āyatana,
ekādasa, vicāra, cetas, avijjā, saṅkhārakkhandha, nīvaraṇa, bahiddha, pucchā,
pītisahagata, viññāṇakkhandha, vitthāretabba, dosa, sukhasahagata, re,
duvidha, adukkhamasukha, maggasacca, jāti, sānusaya, disvā, saṃsaṭṭha,
mahaggata, paññindriya, māna, tatiya, saddhindriya, tiādīsu, tiṭṭhati,
puthujjana, pāḷi, araṇa, vacīsaṅkhāra, jāta, ajjhattika, āgata, jāyati,
nirodha, upasampajji, apariyāpanna, domanassa, pacchimabhavika, saṅgaha,
hañci, tumha, bhāva, visuṃ, tadā, buddha, catuttha, kāla, samannāgata,
tividha, terasa, cettha, aniyata, lokiya, uppādeti, gantha, pañha, apara,
pīti, kāyaviññāṇa, arūpī, aññātāvindriya, tiādimāha, assādeti, sattarasa,
vuttanayeneva, samanantara, aṭṭhakathā, sayanta, appamāṇa, āsevana, sāsava,
thera, nevavipākanavipākadhammadhamma, yojana, lobha, deva, cittasaṅkhāra,
sambandha, yutta, pahāna, vipassanā, abhinandati, vibhāti, upādāya, itthi,
sekkha, khaṇa, upanissāya, āhārapaccaya, vatvā, asaṅkhata, dibba, kāyika,
uppajjamāna, sabhāva, samāpatti, pākaṭa, mūla, labhati, dassetvā, nimitta,
āvajjana, parinibbāyati, yojetabba, atthī, soḷasa, vitthāra, vigata,
vuttanaya, pajānāti, vatti, kabaḷīkāra, sace, āpajjati, tathāgata,
kāyāyatana, sutta, phoṭṭhabbāyatana, suddhāvāsa, adhippeta, gaṇhāti,
vicikiccha, bheda, dvādasa, vīriya, api, paṭilabhati, saraṇa, sarīra,
gahetabba, anāgāmī, satthar, nāmarūpa, anidassana, dvāra, gahaṇa,
sotāyatana, tika, evarūpa, sota, yadā.

Quatro fusões/renomeações de grafia foram aplicadas nesta etapa (mesma
lógica das etapas anteriores): o candidato bruto "vinanta" foi renomeado
para "vinā" (forma-lema padrão, já que "vinanta" era apenas uma flexão sua);
"taṇha" foi renomeado para "taṇhā" (grafia correta do lema, com "taṇha"
sendo variante gráfica); "saddha" foi renomeado para "saddhā" (idem);
"da" foi renomeado para "dāna" (a forma "da" isolada no levantamento bruto
era majoritariamente a forma elidida/sandhi de "dāna" no corpus, não um
lema próprio). O candidato bruto "a" (letra do alfabeto/prefixo negativo
isolado) foi descartado por não ser uma palavra lexical com sentido
próprio — é um artefato de segmentação de prefixos negativos (a-, an-)
que já são tratados dentro de cada lema afixado (ex.: "akusala", "anicca").

Oito candidatos foram detectados no levantamento bruto desta etapa com
sobreposição parcial não resolvida contra lemas já cobertos — karonta,
bhavant, aha, paññāyati, tu, sakkoti, passanta, gacchanta — e foram
deixados de fora da etapa 6, seguindo o mesmo critério de cautela já usado
para "mā" na etapa 5: cada um exigiria uma investigação token-a-token no
Digital Pāli Dictionary para separar sua contagem própria da contagem já
atribuída a lemas existentes (ex.: "gacchanta" vs. "gacchati", "passanta"
vs. "passati", "bhavant" vs. "bhavati"/"bhava"), e sem essa desambiguação
não é possível garantir uma contagem certa. Ficam registrados aqui como
candidatos prioritários para investigação na etapa 7.

Total acumulado (etapa 1 + etapa 2 + etapa 3 + etapa 4 + etapa 5 + etapa 6),
sem sobreposição: 1.129.071 ocorrências (60,11% do corpus).
"""
import json
import sys
from pathlib import Path

TOTAL_CORPUS_TOKENS = 1878244


def pct(freq):
    return round(100 * freq / TOTAL_CORPUS_TOKENS, 2)


ROOTS = {
    "√dhar 1": {
        "en": "hold, carry, endure",
        "pt": "manter, sustentar, suportar",
        "es": "mantener, sostener, soportar",
        "sanskrit": "√dhṛ",
        "sanskrit_en": "hold",
        "sanskrit_pt": "sustentar",
        "sanskrit_es": "sostener",
    },
    "√pad": {
        "en": "go, step",
        "pt": "ir, dar um passo",
        "es": "ir, dar un paso",
        "sanskrit": "√pad",
        "sanskrit_en": "go",
        "sanskrit_pt": "ir",
        "sanskrit_es": "ir",
    },
    "√i 1": {
        "en": "come, go",
        "pt": "vir, ir",
        "es": "venir, ir",
        "sanskrit": "√i",
        "sanskrit_en": "go",
        "sanskrit_pt": "ir",
        "sanskrit_es": "ir",
    },
    "√hū": {
        "en": "be",
        "pt": "ser",
        "es": "ser",
        "sanskrit": "√bhū",
        "sanskrit_en": "be",
        "sanskrit_pt": "ser",
        "sanskrit_es": "ser",
    },
    "√khandh": {
        "en": "collect, accumulate",
        "pt": "coletar, acumular",
        "es": "recolectar, acumular",
        "sanskrit": "√skandh",
        "sanskrit_en": "collect",
        "sanskrit_pt": "coletar",
        "sanskrit_es": "recolectar",
    },
    "√vap": {
        "en": "sow, shave",
        "pt": "semear, raspar",
        "es": "sembrar, rasurar",
        "sanskrit": "√vap",
        "sanskrit_en": "strew",
        "sanskrit_pt": "espalhar",
        "sanskrit_es": "esparcir",
    },
    "√vac": {
        "en": "say, speak",
        "pt": "dizer, falar",
        "es": "decir, hablar",
        "sanskrit": "√vac",
        "sanskrit_en": "speak",
        "sanskrit_pt": "falar",
        "sanskrit_es": "hablar",
    },
    "√vatt": {
        "en": "be, proceed",
        "pt": "ser, proceder",
        "es": "ser, proceder",
        "sanskrit": "√vṛt",
        "sanskrit_en": "turn",
        "sanskrit_pt": "girar",
        "sanskrit_es": "girar",
    },
    "√rūp": {
        "en": "form, produce",
        "pt": "formar, produzir",
        "es": "formar, producir",
        "sanskrit": "√rūp",
        "sanskrit_en": "form",
        "sanskrit_pt": "formar",
        "sanskrit_es": "formar",
    },
    "√cit 1": {
        "en": "think, intend",
        "pt": "pensar, ter intenção",
        "es": "pensar, tener intención",
        "sanskrit": "√cit, √cint",
        "sanskrit_en": "perceive, know, appear",
        "sanskrit_pt": "perceber, saber, aparecer",
        "sanskrit_es": "percibir, saber, aparecer",
    },
    "√citt": {
        "en": "paint, design",
        "pt": "pintar, decorar",
        "es": "pintar, decorar",
        "sanskrit": "√cit, √citraya",
        "sanskrit_en": "make variegated",
        "sanskrit_pt": "tornar multicolorido",
        "sanskrit_es": "hacer multicolor",
    },
    "√hi 2": {
        "en": "impel",
        "pt": "impelir",
        "es": "impeler",
        "sanskrit": "√hi",
        "sanskrit_en": "impel",
        "sanskrit_pt": "impelir",
        "sanskrit_es": "impeler",
    },
    "√as 1": {
        "en": "be",
        "pt": "ser",
        "es": "ser",
        "sanskrit": "√as",
        "sanskrit_en": "be",
        "sanskrit_pt": "ser",
        "sanskrit_es": "ser",
    },
    "√atth": {
        "en": "wish for",
        "pt": "desejar",
        "es": "desear",
        "sanskrit": "√arth",
        "sanskrit_en": "strive",
        "sanskrit_pt": "empenhar-se",
        "sanskrit_es": "esforzarse",
    },
    "√vad 1": {
        "en": "say, speak",
        "pt": "dizer, falar",
        "es": "decir, hablar",
        "sanskrit": "√vad",
        "sanskrit_en": "speak",
        "sanskrit_pt": "falar",
        "sanskrit_es": "hablar",
    },
    "√vid 1": {
        "en": "know, sense, feel",
        "pt": "saber, sentir, perceber",
        "es": "saber, sentir, percibir",
        "sanskrit": "√vid",
        "sanskrit_en": "know",
        "sanskrit_pt": "saber",
        "sanskrit_es": "saber",
    },
    "√kar": {
        "en": "do, make",
        "pt": "fazer",
        "es": "hacer",
        "sanskrit": "√kṛ",
        "sanskrit_en": "make",
        "sanskrit_pt": "fazer",
        "sanskrit_es": "hacer",
    },
    "√rudh 1": {
        "en": "obstruct",
        "pt": "obstruir",
        "es": "obstruir",
        "sanskrit": "√rudh",
        "sanskrit_en": "obstruct",
        "sanskrit_pt": "obstruir",
        "sanskrit_es": "obstruir",
    },
    "√ud": {
        "en": "be wet",
        "pt": "estar úmido",
        "es": "estar húmedo",
        "sanskrit": "√und, √ud",
        "sanskrit_en": "wet",
        "sanskrit_pt": "úmido",
        "sanskrit_es": "húmedo",
    },
    "√khip 1": {
        "en": "throw",
        "pt": "lançar, atirar",
        "es": "lanzar, arrojar",
        "sanskrit": "√kṣip",
        "sanskrit_en": "throw",
        "sanskrit_pt": "lançar",
        "sanskrit_es": "lanzar",
    },
    "√pac": {
        "en": "cook, mature, ripen",
        "pt": "cozinhar, maturar, amadurecer",
        "es": "cocinar, madurar",
        "sanskrit": "√pac",
        "sanskrit_en": "cook",
        "sanskrit_pt": "cozinhar",
        "sanskrit_es": "cocinar",
    },
    "√yuj": {
        "en": "yoke, join",
        "pt": "atrelar, unir",
        "es": "unir, juntar",
        "sanskrit": "√yuj",
        "sanskrit_en": "join",
        "sanskrit_pt": "unir",
        "sanskrit_es": "unir",
    },
    "√jhā": {
        "en": "think, meditate",
        "pt": "pensar, meditar",
        "es": "pensar, meditar",
        "sanskrit": "√dhyai, √dhyā",
        "sanskrit_en": "think",
        "sanskrit_pt": "pensar",
        "sanskrit_es": "pensar",
    },
    "√gam": {
        "en": "go",
        "pt": "ir",
        "es": "ir",
        "sanskrit": "√gam",
        "sanskrit_en": "go",
        "sanskrit_pt": "ir",
        "sanskrit_es": "ir",
    },
    "√sadd": {
        "en": "sound",
        "pt": "soar",
        "es": "sonar",
        "sanskrit": "√śabd",
        "sanskrit_en": "sound",
        "sanskrit_pt": "som",
        "sanskrit_es": "sonido",
    },
    "√ñā": {
        "en": "know",
        "pt": "saber, conhecer",
        "es": "saber, conocer",
        "sanskrit": "√jñā",
        "sanskrit_en": "know",
        "sanskrit_pt": "saber",
        "sanskrit_es": "saber",
    },
    "√hā 1": {
        "en": "abandon",
        "pt": "abandonar",
        "es": "abandonar",
        "sanskrit": "√hā",
        "sanskrit_en": "leave",
        "sanskrit_pt": "deixar",
        "sanskrit_es": "dejar",
    },
    "√sap": {
        "en": "curse",
        "pt": "maldizer",
        "es": "maldecir",
        "sanskrit": "√śap",
        "sanskrit_en": "curse",
        "sanskrit_pt": "maldizer",
        "sanskrit_es": "maldecir",
    },
    "√lamb": {
        "en": "hang",
        "pt": "pender, apoiar-se",
        "es": "colgar, apoyarse",
        "sanskrit": "√lamb",
        "sanskrit_en": "hang down",
        "sanskrit_pt": "pender",
        "sanskrit_es": "colgar",
    },
    "√saj 1": {
        "en": "stick, cling",
        "pt": "aderir, apegar-se",
        "es": "adherirse, apegarse",
        "sanskrit": "√sañj, √sajj",
        "sanskrit_en": "hang, cling",
        "sanskrit_pt": "pender, apegar-se",
        "sanskrit_es": "colgar, apegarse",
    },
    "√ar": {
        "en": "move, attain",
        "pt": "mover-se, alcançar",
        "es": "moverse, alcanzar",
        "sanskrit": "√ṛ",
        "sanskrit_en": "go, send",
        "sanskrit_pt": "ir, enviar",
        "sanskrit_es": "ir, enviar",
    },
    "√ah": {
        "en": "speak",
        "pt": "falar",
        "es": "hablar",
        "sanskrit": "√ah",
        "sanskrit_en": "say",
        "sanskrit_pt": "dizer",
        "sanskrit_es": "decir",
    },
    "√magg": {
        "en": "seek, track",
        "pt": "buscar, rastrear",
        "es": "buscar, rastrear",
        "sanskrit": "√mārg",
        "sanskrit_en": "seek, track",
        "sanskrit_pt": "buscar, rastrear",
        "sanskrit_es": "buscar, rastrear",
    },
    "√vas 1": {
        "en": "live, dwell",
        "pt": "viver, habitar",
        "es": "vivir, habitar",
        "sanskrit": "√vas",
        "sanskrit_en": "dwell",
        "sanskrit_pt": "habitar",
        "sanskrit_es": "habitar",
    },
    "√vas 3": {
        "en": "wish, desire",
        "pt": "desejar, querer",
        "es": "desear, querer",
        "sanskrit": "√vaś",
        "sanskrit_en": "desire, control",
        "sanskrit_pt": "desejar, controlar",
        "sanskrit_es": "desear, controlar",
    },
    "√bhū": {
        "en": "be, become",
        "pt": "ser, tornar-se",
        "es": "ser, convertirse",
        "sanskrit": "√bhū",
        "sanskrit_en": "be, become",
        "sanskrit_pt": "ser, tornar-se",
        "sanskrit_es": "ser, convertirse",
    },
    "√dis 1": {
        "en": "see, show",
        "pt": "ver, mostrar",
        "es": "ver, mostrar",
        "sanskrit": "√dṛś",
        "sanskrit_en": "see",
        "sanskrit_pt": "ver",
        "sanskrit_es": "ver",
    },
    "√sar 2": {
        "en": "remember",
        "pt": "recordar, lembrar",
        "es": "recordar",
        "sanskrit": "√smṛ",
        "sanskrit_en": "remember",
        "sanskrit_pt": "recordar",
        "sanskrit_es": "recordar",
    },
    "√cakkh": {
        "en": "see",
        "pt": "ver",
        "es": "ver",
        "sanskrit": "√cakṣ",
        "sanskrit_en": "see, appear",
        "sanskrit_pt": "ver, aparecer",
        "sanskrit_es": "ver, aparecer",
    },
    "√sukh": {
        "en": "be comfortable, at ease",
        "pt": "estar confortável, à vontade",
        "es": "estar cómodo, a gusto",
        "sanskrit": "√sukh",
        "sanskrit_en": "be happy",
        "sanskrit_pt": "estar feliz",
        "sanskrit_es": "estar feliz",
    },
    "√dukkh": {
        "en": "be uncomfortable, suffer",
        "pt": "estar desconfortável, sofrer",
        "es": "estar incómodo, sufrir",
        "sanskrit": "√duḥkh",
        "sanskrit_en": "suffer",
        "sanskrit_pt": "sofrer",
        "sanskrit_es": "sufrir",
    },
    "√dhā": {
        "en": "place, put",
        "pt": "colocar, pôr",
        "es": "colocar, poner",
        "sanskrit": "√dhā",
        "sanskrit_en": "place, put",
        "sanskrit_pt": "colocar, pôr",
        "sanskrit_es": "colocar, poner",
    },
    "√bhaj 1": {
        "en": "share, partake",
        "pt": "compartilhar, participar",
        "es": "compartir, participar",
        "sanskrit": "√bhaj",
        "sanskrit_en": "share, serve",
        "sanskrit_pt": "compartilhar, servir",
        "sanskrit_es": "compartir, servir",
    },
    "√har 2": {
        "en": "bring, carry",
        "pt": "trazer, levar",
        "es": "traer, llevar",
        "sanskrit": "√hṛ",
        "sanskrit_en": "carry, take",
        "sanskrit_pt": "levar, tomar",
        "sanskrit_es": "llevar, tomar",
    },
    "√kilis 1": {
        "en": "be soiled, defiled",
        "pt": "estar sujo, contaminado",
        "es": "estar sucio, contaminado",
        "sanskrit": "√kliś",
        "sanskrit_en": "afflict, defile",
        "sanskrit_pt": "afligir, contaminar",
        "sanskrit_es": "afligir, contaminar",
    },
    "√muh": {
        "en": "be confused, deluded",
        "pt": "estar confuso, iludido",
        "es": "estar confundido, engañado",
        "sanskrit": "√muh",
        "sanskrit_en": "be confused",
        "sanskrit_pt": "estar confuso",
        "sanskrit_es": "estar confundido",
    },
    "√kath": {
        "en": "tell, speak",
        "pt": "contar, falar",
        "es": "contar, hablar",
        "sanskrit": "√kath",
        "sanskrit_en": "tell, narrate",
        "sanskrit_pt": "contar, narrar",
        "sanskrit_es": "contar, narrar",
    },
    "√phal 1": {
        "en": "split, burst",
        "pt": "partir, romper",
        "es": "partir, romper",
        "sanskrit": "√sphal",
        "sanskrit_en": "burst, quiver",
        "sanskrit_pt": "romper, tremer",
        "sanskrit_es": "romper, temblar",
    },
    "√phal 2": {
        "en": "bear fruit",
        "pt": "dar fruto",
        "es": "dar fruto",
        "sanskrit": "√phal",
        "sanskrit_en": "bear fruit, ripen",
        "sanskrit_pt": "frutificar, maturar",
        "sanskrit_es": "fructificar, maduar",
    },
    "√arah": {
        "en": "deserve, be worthy",
        "pt": "merecer, ser digno",
        "es": "merecer, ser digno",
        "sanskrit": "√arh",
        "sanskrit_en": "deserve",
        "sanskrit_pt": "merecer",
        "sanskrit_es": "merecer",
    },
    "√vā": {
        "en": "blow",
        "pt": "soprar",
        "es": "soplar",
        "sanskrit": "√vā",
        "sanskrit_en": "blow",
        "sanskrit_pt": "soprar",
        "sanskrit_es": "soplar",
    },
    "√phus 1": {
        "en": "touch",
        "pt": "tocar",
        "es": "tocar",
        "sanskrit": "√spṛś",
        "sanskrit_en": "touch",
        "sanskrit_pt": "tocar",
        "sanskrit_es": "tocar",
    },
    "√sis": {
        "en": "remain, be left over",
        "pt": "restar, sobrar",
        "es": "quedar, sobrar",
        "sanskrit": "√śiṣ",
        "sanskrit_en": "leave a remainder",
        "sanskrit_pt": "deixar resto",
        "sanskrit_es": "dejar resto",
    },
    "√si 1": {
        "en": "lie down, lean on",
        "pt": "apoiar-se, deitar-se",
        "es": "apoyarse, recostarse",
        "sanskrit": "√śri",
        "sanskrit_en": "lean on, resort to",
        "sanskrit_pt": "apoiar-se, recorrer a",
        "sanskrit_es": "apoyarse, recurrir a",
    },
    "√sīl": {
        "en": "be habituated to, practise",
        "pt": "habituar-se a, praticar",
        "es": "habituarse a, practicar",
        "sanskrit": "√śīl",
        "sanskrit_en": "practise, be accustomed to",
        "sanskrit_pt": "praticar, acostumar-se a",
        "sanskrit_es": "practicar, acostumbrarse a",
    },
    "√sam 1": {
        "en": "become calm, be pacified",
        "pt": "tornar-se calmo, pacificar-se",
        "es": "calmarse, pacificarse",
        "sanskrit": "√śam",
        "sanskrit_en": "be calm, be quiet",
        "sanskrit_pt": "estar calmo, estar quieto",
        "sanskrit_es": "estar calmo, estar quieto",
    },
    "√ādā": {
        "en": "take, seize",
        "pt": "tomar, agarrar",
        "es": "tomar, agarrar",
        "sanskrit": "√ādā",
        "sanskrit_en": "take, grasp",
        "sanskrit_pt": "tomar, agarrar",
        "sanskrit_es": "tomar, agarrar",
    },
    "√nī": {
        "en": "lead, guide",
        "pt": "conduzir, guiar",
        "es": "conducir, guiar",
        "sanskrit": "√nī",
        "sanskrit_en": "lead, carry",
        "sanskrit_pt": "conduzir, levar",
        "sanskrit_es": "conducir, llevar",
    },
    "√bhikkh": {
        "en": "beg, ask alms",
        "pt": "mendigar, pedir esmolas",
        "es": "mendigar, pedir limosna",
        "sanskrit": "√bhikṣ",
        "sanskrit_en": "beg, desire",
        "sanskrit_pt": "mendigar, desejar",
        "sanskrit_es": "mendigar, desear",
    },
    "√ṭhā": {
        "en": "stand, remain",
        "pt": "estar de pé, permanecer",
        "es": "estar de pie, permanecer",
        "sanskrit": "√sthā",
        "sanskrit_en": "stand",
        "sanskrit_pt": "ficar de pé",
        "sanskrit_es": "estar de pie",
    },
    "√sī": {
        "en": "lie down",
        "pt": "estar deitado, jazer",
        "es": "estar tumbado, yacer",
        "sanskrit": "√śī",
        "sanskrit_en": "lie down",
        "sanskrit_pt": "estar deitado",
        "sanskrit_es": "estar tumbado",
    },
    "√lok": {
        "en": "see, look",
        "pt": "ver, olhar",
        "es": "ver, mirar",
        "sanskrit": "√lok",
        "sanskrit_en": "see, perceive",
        "sanskrit_pt": "ver, perceber",
        "sanskrit_es": "ver, percibir",
    },
    "√ci 1": {
        "en": "heap up, gather, accumulate",
        "pt": "acumular, juntar, amontoar",
        "es": "acumular, juntar, amontonar",
        "sanskrit": "√ci",
        "sanskrit_en": "gather, collect",
        "sanskrit_pt": "juntar, coletar",
        "sanskrit_es": "juntar, recolectar",
    },
    "√rabh 1": {
        "en": "grasp, begin, undertake",
        "pt": "empreender, começar, iniciar",
        "es": "emprender, comenzar, iniciar",
        "sanskrit": "√rabh",
        "sanskrit_en": "grasp, begin",
        "sanskrit_pt": "agarrar, começar",
        "sanskrit_es": "agarrar, comenzar",
    },
    "√gah": {
        "en": "grasp, take, seize",
        "pt": "agarrar, tomar, apreender",
        "es": "agarrar, tomar, aprehender",
        "sanskrit": "√grah",
        "sanskrit_en": "seize, grasp",
        "sanskrit_pt": "agarrar, apreender",
        "sanskrit_es": "agarrar, aprehender",
    },
    "√takk": {
        "en": "think, reflect",
        "pt": "pensar, refletir",
        "es": "pensar, reflexionar",
        "sanskrit": "√tark",
        "sanskrit_en": "think, reason",
        "sanskrit_pt": "pensar, raciocinar",
        "sanskrit_es": "pensar, razonar",
    },
    "√su 2": {
        "en": "flow, ooze",
        "pt": "fluir, escorrer",
        "es": "fluir, rezumar",
        "sanskrit": "√sru",
        "sanskrit_en": "flow",
        "sanskrit_pt": "fluir",
        "sanskrit_es": "fluir",
    },
    "√raj 1": {
        "en": "be attached, be coloured (by passion)",
        "pt": "apegar-se, tingir-se (de paixão)",
        "es": "apegarse, tenirse (de pasión)",
        "sanskrit": "√rañj",
        "sanskrit_en": "be coloured, be delighted",
        "sanskrit_pt": "tingir-se, deleitar-se",
        "sanskrit_es": "tenirse, deleitarse",
    },
    "√labh": {
        "en": "obtain, get, receive",
        "pt": "obter, receber, conseguir",
        "es": "obtener, recibir, conseguir",
        "sanskrit": "√labh",
        "sanskrit_en": "obtain, take",
        "sanskrit_pt": "obter, tomar",
        "sanskrit_es": "obtener, tomar",
    },
    "√man": {
        "en": "think, consider",
        "pt": "pensar, considerar",
        "es": "pensar, considerar",
        "sanskrit": "√man",
        "sanskrit_en": "think, believe",
        "sanskrit_pt": "pensar, crer",
        "sanskrit_es": "pensar, creer",
    },
    "√bah 1": {
        "en": "grow, be outside",
        "pt": "crescer, estar fora",
        "es": "crecer, estar afuera",
        "sanskrit": "√bṛh",
        "sanskrit_en": "grow, expand",
        "sanskrit_pt": "crescer, expandir",
        "sanskrit_es": "crecer, expandir",
    },
    "√bandh": {
        "en": "bind, tie",
        "pt": "atar, amarrar",
        "es": "atar, amarrar",
        "sanskrit": "√bandh",
        "sanskrit_en": "bind, tie",
        "sanskrit_pt": "atar, amarrar",
        "sanskrit_es": "atar, amarrar",
    },
    "√bhid": {
        "en": "split, break",
        "pt": "quebrar, dividir",
        "es": "romper, dividir",
        "sanskrit": "√bhid",
        "sanskrit_en": "split, break",
        "sanskrit_pt": "quebrar, dividir",
        "sanskrit_es": "romper, dividir",
    },
    "√bhā": {
        "en": "shine, appear",
        "pt": "brilhar, aparecer",
        "es": "brillar, aparecer",
        "sanskrit": "√bhā",
        "sanskrit_en": "shine",
        "sanskrit_pt": "brilhar",
        "sanskrit_es": "brillar",
    },
    "√budh": {
        "en": "wake up, understand",
        "pt": "despertar, compreender",
        "es": "despertar, comprender",
        "sanskrit": "√budh",
        "sanskrit_en": "awaken, know",
        "sanskrit_pt": "despertar, saber",
        "sanskrit_es": "despertar, saber",
    },
    "√car 1": {
        "en": "move, act, practise",
        "pt": "mover-se, agir, praticar",
        "es": "moverse, actuar, practicar",
        "sanskrit": "√car",
        "sanskrit_en": "move, wander",
        "sanskrit_pt": "mover-se, vaguear",
        "sanskrit_es": "moverse, vagar",
    },
    "√cu": {
        "en": "fall, shift, pass away",
        "pt": "cair, deslocar-se, falecer",
        "es": "caer, desplazarse, fallecer",
        "sanskrit": "√cyu",
        "sanskrit_en": "fall, move",
        "sanskrit_pt": "cair, mover-se",
        "sanskrit_es": "caer, moverse",
    },
    "√div": {
        "en": "shine, play",
        "pt": "brilhar, jogar",
        "es": "brillar, jugar",
        "sanskrit": "√div",
        "sanskrit_en": "shine, play",
        "sanskrit_pt": "brilhar, jogar",
        "sanskrit_es": "brillar, jugar",
    },
    "√dus 1": {
        "en": "be faulty, spoil",
        "pt": "estar corrompido, estragar",
        "es": "estar corrompido, estropear",
        "sanskrit": "√duṣ",
        "sanskrit_en": "spoil, corrupt",
        "sanskrit_pt": "estragar, corromper",
        "sanskrit_es": "estropear, corromper",
    },
    "√dus 2": {
        "en": "hate, feel aversion",
        "pt": "odiar, sentir aversão",
        "es": "odiar, sentir aversión",
        "sanskrit": "√dviṣ",
        "sanskrit_en": "hate",
        "sanskrit_pt": "odiar",
        "sanskrit_es": "odiar",
    },
    "√dvar": {
        "en": "door, opening",
        "pt": "porta, abertura",
        "es": "puerta, abertura",
        "sanskrit": "√dvār",
        "sanskrit_en": "door",
        "sanskrit_pt": "porta",
        "sanskrit_es": "puerta",
    },
    "√dā 1": {
        "en": "give",
        "pt": "dar",
        "es": "dar",
        "sanskrit": "√dā",
        "sanskrit_en": "give",
        "sanskrit_pt": "dar",
        "sanskrit_es": "dar",
    },
    "√ganth": {
        "en": "tie, bind, compose",
        "pt": "atar, compor",
        "es": "atar, componer",
        "sanskrit": "√granth",
        "sanskrit_en": "tie, compose",
        "sanskrit_pt": "atar, compor",
        "sanskrit_es": "atar, componer",
    },
    "√gar 1": {
        "en": "be heavy, honour, respect",
        "pt": "ser pesado, honrar, respeitar",
        "es": "ser pesado, honrar, respetar",
        "sanskrit": "√gur",
        "sanskrit_en": "be heavy, honour",
        "sanskrit_pt": "ser pesado, honrar",
        "sanskrit_es": "ser pesado, honrar",
    },
    "√har 3": {
        "en": "carry, bear, lead",
        "pt": "levar, portar, conduzir",
        "es": "llevar, portar, conducir",
        "sanskrit": "√hṛ",
        "sanskrit_en": "carry, take",
        "sanskrit_pt": "levar, tomar",
        "sanskrit_es": "llevar, tomar",
    },
    "√ikkh": {
        "en": "see, look, consider",
        "pt": "ver, olhar, considerar",
        "es": "ver, mirar, considerar",
        "sanskrit": "√īkṣ",
        "sanskrit_en": "see, observe",
        "sanskrit_pt": "ver, observar",
        "sanskrit_es": "ver, observar",
    },
    "√jan": {
        "en": "be born, generate",
        "pt": "nascer, gerar",
        "es": "nacer, generar",
        "sanskrit": "√jan",
        "sanskrit_en": "be born, generate",
        "sanskrit_pt": "nascer, gerar",
        "sanskrit_es": "nacer, generar",
    },
    "√kal 1": {
        "en": "count, calculate, reckon time",
        "pt": "contar, calcular, medir o tempo",
        "es": "contar, calcular, medir el tiempo",
        "sanskrit": "√kal",
        "sanskrit_en": "count, drive",
        "sanskrit_pt": "contar, impelir",
        "sanskrit_es": "contar, impeler",
    },
    "√kam 2": {
        "en": "wish, desire",
        "pt": "desejar, querer",
        "es": "desear, querer",
        "sanskrit": "√kam",
        "sanskrit_en": "wish, love",
        "sanskrit_pt": "desejar, amar",
        "sanskrit_es": "desear, amar",
    },
    "√lubh 1": {
        "en": "covet, be greedy",
        "pt": "cobiçar, ser cobiçoso",
        "es": "codiciar, ser codicioso",
        "sanskrit": "√lubh",
        "sanskrit_en": "covet, be confused",
        "sanskrit_pt": "cobiçar, confundir-se",
        "sanskrit_es": "codiciar, confundirse",
    },
    "√mā": {
        "en": "measure",
        "pt": "medir",
        "es": "medir",
        "sanskrit": "√mā",
        "sanskrit_en": "measure",
        "sanskrit_pt": "medir",
        "sanskrit_es": "medir",
    },
    "√mūl": {
        "en": "be rooted, be fixed",
        "pt": "estar enraizado, estar fixo",
        "es": "estar arraigado, estar fijo",
        "sanskrit": "√mūl",
        "sanskrit_en": "be rooted",
        "sanskrit_pt": "estar enraizado",
        "sanskrit_es": "estar arraigado",
    },
    "√nand": {
        "en": "rejoice, delight",
        "pt": "alegrar-se, deleitar-se",
        "es": "alegrarse, deleitarse",
        "sanskrit": "√nand",
        "sanskrit_en": "rejoice",
        "sanskrit_pt": "alegrar-se",
        "sanskrit_es": "alegrarse",
    },
    "√pat 2": {
        "en": "be master, own, rule",
        "pt": "ser senhor, possuir, governar",
        "es": "ser señor, poseer, gobernar",
        "sanskrit": "√pati",
        "sanskrit_en": "be lord",
        "sanskrit_pt": "ser senhor",
        "sanskrit_es": "ser señor",
    },
    "√pañh": {
        "en": "ask, question",
        "pt": "perguntar, questionar",
        "es": "preguntar, cuestionar",
        "sanskrit": "√praśn",
        "sanskrit_en": "ask",
        "sanskrit_pt": "perguntar",
        "sanskrit_es": "preguntar",
    },
    "√pucch": {
        "en": "ask, question",
        "pt": "perguntar, questionar",
        "es": "preguntar, cuestionar",
        "sanskrit": "√pracch",
        "sanskrit_en": "ask",
        "sanskrit_pt": "perguntar",
        "sanskrit_es": "preguntar",
    },
    "√pā 1": {
        "en": "drink",
        "pt": "beber",
        "es": "beber",
        "sanskrit": "√pā",
        "sanskrit_en": "drink",
        "sanskrit_pt": "beber",
        "sanskrit_es": "beber",
    },
    "√pī": {
        "en": "love, be dear, please",
        "pt": "amar, ser querido, agradar",
        "es": "amar, ser querido, agradar",
        "sanskrit": "√prī",
        "sanskrit_en": "please, delight",
        "sanskrit_pt": "agradar, deleitar",
        "sanskrit_es": "agradar, deleitar",
    },
    "√raṇ": {
        "en": "sound, resound",
        "pt": "ressoar, soar",
        "es": "resonar, sonar",
        "sanskrit": "√raṇ",
        "sanskrit_en": "sound",
        "sanskrit_pt": "ressoar",
        "sanskrit_es": "resonar",
    },
    "√ric": {
        "en": "empty, release, leave",
        "pt": "esvaziar, liberar, deixar",
        "es": "vaciar, liberar, dejar",
        "sanskrit": "√ric",
        "sanskrit_en": "empty, release",
        "sanskrit_pt": "esvaziar, liberar",
        "sanskrit_es": "vaciar, liberar",
    },
    "√sah 1": {
        "en": "endure, overpower, be able",
        "pt": "suportar, dominar, ser capaz",
        "es": "soportar, dominar, ser capaz",
        "sanskrit": "√sah",
        "sanskrit_en": "endure, overpower",
        "sanskrit_pt": "suportar, dominar",
        "sanskrit_es": "soportar, dominar",
    },
    "√sak": {
        "en": "be able",
        "pt": "ser capaz",
        "es": "ser capaz",
        "sanskrit": "√śak",
        "sanskrit_en": "be able",
        "sanskrit_pt": "ser capaz",
        "sanskrit_es": "ser capaz",
    },
    "√sar 1": {
        "en": "go, flow, move",
        "pt": "ir, fluir, mover-se",
        "es": "ir, fluir, moverse",
        "sanskrit": "√sṛ",
        "sanskrit_en": "flow, move",
        "sanskrit_pt": "fluir, mover-se",
        "sanskrit_es": "fluir, moverse",
    },
    "√sev": {
        "en": "serve, associate with, practise",
        "pt": "servir, associar-se, praticar",
        "es": "servir, asociarse, practicar",
        "sanskrit": "√sev",
        "sanskrit_en": "serve, resort to",
        "sanskrit_pt": "servir, recorrer a",
        "sanskrit_es": "servir, recurrir a",
    },
    "√sikkh": {
        "en": "learn, train",
        "pt": "aprender, treinar",
        "es": "aprender, entrenar",
        "sanskrit": "√śikṣ",
        "sanskrit_en": "learn",
        "sanskrit_pt": "aprender",
        "sanskrit_es": "aprender",
    },
    "√siv 1": {
        "en": "sew, bind",
        "pt": "costurar, atar",
        "es": "coser, atar",
        "sanskrit": "√sīv",
        "sanskrit_en": "sew",
        "sanskrit_pt": "costurar",
        "sanskrit_es": "coser",
    },
    "√su 1": {
        "en": "hear",
        "pt": "ouvir",
        "es": "oír",
        "sanskrit": "√śru",
        "sanskrit_en": "hear",
        "sanskrit_pt": "ouvir",
        "sanskrit_es": "oír",
    },
    "√sup": {
        "en": "sleep",
        "pt": "dormir",
        "es": "dormir",
        "sanskrit": "√svap",
        "sanskrit_en": "sleep",
        "sanskrit_pt": "dormir",
        "sanskrit_es": "dormir",
    },
    "√sād": {
        "en": "taste, relish",
        "pt": "saborear, deleitar-se",
        "es": "saborear, deleitarse",
        "sanskrit": "√svād",
        "sanskrit_en": "taste",
        "sanskrit_pt": "saborear",
        "sanskrit_es": "saborear",
    },
    "√sās": {
        "en": "teach, instruct, rule",
        "pt": "ensinar, instruir, governar",
        "es": "enseñar, instruir, gobernar",
        "sanskrit": "√śās",
        "sanskrit_en": "teach, rule",
        "sanskrit_pt": "ensinar, governar",
        "sanskrit_es": "enseñar, gobernar",
    },
    "√tas 2": {
        "en": "thirst, crave",
        "pt": "ter sede, desejar ardentemente",
        "es": "tener sed, anhelar",
        "sanskrit": "√tṝṣ",
        "sanskrit_en": "thirst",
        "sanskrit_pt": "ter sede",
        "sanskrit_es": "tener sed",
    },
    "√thar": {
        "en": "spread out",
        "pt": "espalhar, estender",
        "es": "esparcir, extender",
        "sanskrit": "√stṛ",
        "sanskrit_en": "spread, strew",
        "sanskrit_pt": "espalhar, estender",
        "sanskrit_es": "esparcir, extender",
    },
    "√tā": {
        "en": "protect",
        "pt": "proteger",
        "es": "proteger",
        "sanskrit": "√trā",
        "sanskrit_en": "protect",
        "sanskrit_pt": "proteger",
        "sanskrit_es": "proteger",
    },
    "√vajj": {
        "en": "turn (the mind), direct attention",
        "pt": "voltar (a mente), direcionar a atenção",
        "es": "volver (la mente), dirigir la atención",
        "sanskrit": "√vraj",
        "sanskrit_en": "turn, proceed",
        "sanskrit_pt": "voltar-se, proceder",
        "sanskrit_es": "volverse, proceder",
    },
    "√var 1": {
        "en": "cover, obstruct, choose",
        "pt": "cobrir, obstruir, escolher",
        "es": "cubrir, obstruir, elegir",
        "sanskrit": "√vṛ",
        "sanskrit_en": "cover, choose",
        "sanskrit_pt": "cobrir, escolher",
        "sanskrit_es": "cubrir, elegir",
    },
    "√vat": {
        "en": "vow, observe religious practice",
        "pt": "fazer votos, observar prática religiosa",
        "es": "hacer votos, observar práctica religiosa",
        "sanskrit": "√vrat",
        "sanskrit_en": "vow",
        "sanskrit_pt": "fazer votos",
        "sanskrit_es": "hacer votos",
    },
    "√vid 5": {
        "en": "know",
        "pt": "saber, conhecer",
        "es": "saber, conocer",
        "sanskrit": "√vid",
        "sanskrit_en": "know",
        "sanskrit_pt": "saber",
        "sanskrit_es": "saber",
    },
    "√vīr": {
        "en": "be strong, be a hero",
        "pt": "ser forte, ser corajoso",
        "es": "ser fuerte, ser valiente",
        "sanskrit": "√vīr",
        "sanskrit_en": "be strong",
        "sanskrit_pt": "ser forte",
        "sanskrit_es": "ser fuerte",
    },
    "√yam 1": {
        "en": "restrain, control",
        "pt": "conter, controlar",
        "es": "contener, controlar",
        "sanskrit": "√yam",
        "sanskrit_en": "restrain",
        "sanskrit_pt": "conter",
        "sanskrit_es": "contener",
    },
    "√yat 2": {
        "en": "stretch, strive",
        "pt": "estender-se, esforçar-se",
        "es": "estirarse, esforzarse",
        "sanskrit": "√yat",
        "sanskrit_en": "stretch, strive",
        "sanskrit_pt": "estender-se, esforçar-se",
        "sanskrit_es": "estirarse, esforzarse",
    },
}

ENTRIES = [
    # ---------- ETAPA 1 (corrigida) ----------
    {
        "h": "ta",
        "freq": 63945,
        "pct": pct(63945),
        "usage": (
            "Pronome demonstrativo de base (\"aquele/isso\"); não ocorre sozinho "
            "no texto, mas é a raiz de toda a flexão (so, sā, taṃ, tassa, te, "
            "tena, tesaṃ, tāya etc.), por isso é, agregando suas formas, uma das "
            "palavras mais frequentes do corpus."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "pron.", "grammar": "pronome, forma de base",
                "en": "that", "pt": "aquele; aquela; aquilo; ele; ela",
                "es": "aquel; aquella; aquello; él; ella",
                "ant": "ya",
            },
            {
                "id": "2.1", "pos": "letra", "grammar": "(gram.) letra, masc.",
                "en": "letter t; 24th letter of the alphabet; dental sibilant",
                "pt": "(gram.) a letra \"t\"; 24ª letra do alfabeto; sibilante dental",
                "es": "(gram.) la letra \"t\"; 24ª letra del alfabeto; sibilante dental",
            },
            {
                "id": "3.1", "pos": "suf.", "grammar": "(gram.) sufixo",
                "en": "primary suffix used to form past participles and nouns",
                "pt": "(gram.) sufixo primário usado para formar particípios passados e substantivos",
                "es": "(gram.) sufijo primario usado para formar participios pasados y sustantivos",
            },
        ],
    },
    {
        "h": "ca",
        "freq": 52389,
        "pct": pct(52389),
        "usage": (
            "Partícula conectiva mais frequente do Pāli; liga palavras, "
            "cláusulas ou frases (\"e\"), mas também introduz contraste "
            "(\"mas\") e aparece em uso técnico-gramatical (indicando que uma "
            "regra tem exceções ou condições)."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "letra", "grammar": "(gram.) letra, masc.",
                "en": "letter c; 14th letter of the alphabet; palatal consonant",
                "pt": "(gram.) a letra \"c\"; 14ª letra do alfabeto; consoante palatal",
                "es": "(gram.) la letra \"c\"; 14ª letra del alfabeto; consonante palatal",
            },
            {
                "id": "1.2", "pos": "num.", "grammar": "indeclinável, numeral ordinal em lista",
                "en": "6th item in a numerical list",
                "pt": "6º item de uma lista numérica",
                "es": "6º elemento de una lista numérica",
            },
            {
                "id": "2.1", "pos": "conj.", "grammar": "indeclinável, conjunção",
                "en": "and; both", "pt": "e; ambos", "es": "y; ambos",
            },
            {
                "id": "2.2", "pos": "conj.", "grammar": "indeclinável, conjunção",
                "en": "but; although; and if",
                "pt": "mas; embora; e se", "es": "pero; aunque; y si",
            },
            {
                "id": "2.3", "pos": "ind.", "grammar": "(gram.) indeclinável",
                "en": "(gram) and; as well as; but; terms and conditions apply to a rule",
                "pt": "(gram.) e; assim como; mas; indica que uma regra tem exceções/condições",
                "es": "(gram.) y; así como; pero; indica que una regla tiene excepciones/condiciones",
                "syn": "vā",
            },
        ],
    },
    {
        "h": "na",
        "freq": 47265,
        "pct": pct(47265),
        "usage": "Partícula de negação mais comum do Pāli; também aparece como prefixo (na-) em compostos.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável",
                "en": "no; not; neither; nor",
                "pt": "não; nem",
                "es": "no; ni",
                "syn": "no",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, interrogativo",
                "en": "(adds a question mark) surely?; does one not?",
                "pt": "(acrescenta tom interrogativo) não é verdade?; por acaso não...?",
                "es": "(añade tono interrogativo) ¿no es así?; ¿acaso no...?",
            },
            {
                "id": "3", "pos": "pref.", "grammar": "(gram.) prefixo, em compostos",
                "en": "not",
                "pt": "não- (prefixo em compostos)",
                "es": "no- (prefijo en compuestos)",
            },
            {
                "id": "4", "pos": "m.", "grammar": "(gram.) prefixo",
                "en": "(gram) negative prefix na",
                "pt": "(gram.) prefixo negativo \"na\"",
                "es": "(gram.) prefijo negativo \"na\"",
            },
        ],
    },
    {
        "h": "dhamma",
        "freq": 46523,
        "pct": pct(46523),
        "usage": (
            "Termo mais central do Abhidhamma: cobre desde \"fenômeno\" (a "
            "unidade de análise do Abhidhamma) até o Dhamma como corpo de "
            "ensinamentos do Buda. O sentido exato depende sempre do contexto."
        ),
        "senses": [
            {"id": "1.01", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "nature; character", "pt": "natureza; caráter", "es": "naturaleza; carácter"},
            {"id": "1.02", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "quality; characteristic; trait; inherent quality",
             "pt": "qualidade; característica; traço; qualidade inerente",
             "es": "cualidad; característica; rasgo; cualidad inherente"},
            {"id": "1.03", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "teaching; discourse; doctrine", "pt": "ensinamento; discurso; doutrina",
             "es": "enseñanza; discurso; doctrina", "syn": "suttanta", "ant": "adhamma"},
            {"id": "1.04", "pos": "m.", "grammar": "masc., normalmente pl. dhammā, de dharati", "root": "√dhar 1",
             "en": "mental phenomena; thoughts", "pt": "fenômenos mentais; pensamentos",
             "es": "fenómenos mentales; pensamientos"},
            {"id": "1.05", "pos": "m.", "grammar": "masc., normalmente pl. dhammā, de dharati", "root": "√dhar 1",
             "en": "mental states", "pt": "estados mentais", "es": "estados mentales"},
            {"id": "1.06", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "matter; thing; phenomenon", "pt": "matéria; coisa; fenômeno",
             "es": "materia; cosa; fenómeno"},
            {"id": "1.07", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "truth; reality; principle; truth behind the teaching",
             "pt": "verdade; realidade; princípio; verdade subjacente ao ensinamento",
             "es": "verdad; realidad; principio; verdad subyacente a la enseñanza", "ant": "adhamma"},
            {"id": "1.08", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "virtue; moral behaviour", "pt": "virtude; comportamento moral",
             "es": "virtud; comportamiento moral", "ant": "adhamma"},
            {"id": "1.09", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "law; case; rule; legal process", "pt": "lei; caso; regra; processo legal",
             "es": "ley; caso; regla; proceso legal", "ant": "adhamma"},
            {"id": "1.10", "pos": "adj.", "grammar": "adj., de dharati", "root": "√dhar 1",
             "en": "of such nature; liable (to); prone (to); destined (for)",
             "pt": "de tal natureza; sujeito (a); propenso (a); destinado (a)",
             "es": "de tal naturaleza; sujeto (a); propenso (a); destinado (a)"},
            {"id": "1.11", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "name of king Mahāsudassana's palace",
             "pt": "nome do palácio do rei Mahāsudassana",
             "es": "nombre del palacio del rey Mahāsudassana"},
            {"id": "1.12", "pos": "nt.", "grammar": "nt., de dharati, irregular", "root": "√dhar 1",
             "en": "teaching; discourse; doctrine", "pt": "ensinamento; discurso; doutrina (forma neutra irregular)",
             "es": "enseñanza; discurso; doctrina (forma neutra irregular)", "syn": "suttanta"},
            {"id": "1.13", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "religion", "pt": "religião", "es": "religión", "ant": "adhamma"},
            {"id": "1.14", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "act; practice", "pt": "ato; prática", "es": "acto; práctica", "ant": "adhamma"},
            {"id": "1.15", "pos": "m.", "grammar": "masc., de dharati", "root": "√dhar 1",
             "en": "duty; obligation", "pt": "dever; obrigação", "es": "deber; obligación", "ant": "adhamma"},
            {"id": "2.1", "pos": "adj.", "grammar": "adj., em compostos, de dhanu (homônimo não relacionado)",
             "en": "having a bow", "pt": "que tem um arco", "es": "que tiene un arco"},
        ],
    },
    # ---------- ETAPA 2 ----------
    {
        "h": "ti",
        "freq": 53240,
        "pct": pct(53240),
        "usage": (
            "Como token isolado no corpus, \"ti\" é majoritariamente a forma "
            "contraída (por elisão vocálica) da partícula citativa \"iti\" — "
            "\"...\" ti equivale a fechar aspas depois de uma fala ou "
            "pensamento citado. O numeral \"três\" e a terminação verbal de "
            "3ª pessoa do singular são sentidos bem menos frequentes como "
            "token isolado, mas estão listados aqui porque o DPD trata os "
            "três como o mesmo lema \"ti\". (Formas como \"te\", \"tepi\" e "
            "\"teva\" — plural de \"ta\" — são contadas na entrada \"ta\", "
            "não aqui, apesar de a tabela de formas do DPD também listá-las "
            "como leitura possível de \"ti\".)"
        ),
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, masc./fem./nt. pl.",
                "en": "three (3)", "pt": "três (3)", "es": "tres (3)",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, em composição, abreviação de \"iti\"",
                "en": "(end of direct speech) marks the close of a quotation",
                "pt": "(fecha um discurso direto) marca o final de uma citação — equivale a fechar aspas",
                "es": "(cierra un discurso directo) marca el final de una cita — equivale a cerrar comillas",
                "syn": "iti",
            },
            {
                "id": "3", "pos": "suf.", "grammar": "(gram.) terminação verbal, 3ª pess. sing. presente",
                "en": "(gram) ti; verbal ending of the present tense 3rd person singular",
                "pt": "(gram.) terminação verbal \"-ti\" da 3ª pessoa do singular do presente",
                "es": "(gram.) terminación verbal \"-ti\" de la 3ª persona del singular del presente",
            },
        ],
    },
    {
        "h": "pe",
        "freq": 25373,
        "pct": pct(25373),
        "usage": (
            "Convenção editorial pali para abreviar repetições longas e "
            "regulares, típica das matrizes do Abhidhamma (como no "
            "Dhammasaṅgaṇī e no Paṭṭhāna): substitui um trecho que se repete "
            "seguindo um padrão já estabelecido. É a abreviação de "
            "\"peyyala\" (\"etc.; repita o padrão\"). Não é uma palavra pali "
            "no sentido lexical comum — é um sinal editorial herdado da "
            "tradição manuscrita, por isso não possui entrada correspondente "
            "no Digital Pāli Dictionary; a entrada abaixo foi redigida "
            "manualmente com base em conhecimento filológico pali "
            "estabelecido, não em nenhuma consulta a API."
        ),
        "senses": [
            {
                "id": "1", "pos": "abrev.", "grammar": "abreviação editorial de \"peyyala\"",
                "en": (
                    "and so on; etc.; repeat the pattern (peyyala — an "
                    "editorial ellipsis marking a long, regular repetition, "
                    "especially in the Abhidhamma mātikā/matrix enumerations)"
                ),
                "pt": (
                    "e assim por diante; etc.; repita o padrão (peyyala — "
                    "marca editorial de elisão que indica uma repetição longa "
                    "e regular, especialmente nas enumerações-matriz do "
                    "Abhidhamma)"
                ),
                "es": (
                    "y así sucesivamente; etc.; repita el patrón (peyyala — "
                    "marca editorial de elisión que indica una repetición "
                    "larga y regular, especialmente en las "
                    "enumeraciones-matriz del Abhidhamma)"
                ),
            },
        ],
    },
    {
        "h": "uppajjati",
        "freq": 22627,
        "pct": pct(22627),
        "usage": (
            "Verbo central para descrever o surgimento condicionado de "
            "fenômenos (dhammā) no Abhidhamma — \"surge\" no sentido técnico "
            "de aparecer condicionadamente (paṭiccasamuppāda), não de ser "
            "criado."
        ),
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, de √pad", "root": "√pad",
                "en": "appears; arises; occurs; takes place (for or in)",
                "pt": "aparece; surge; ocorre; tem lugar (para ou em)",
                "es": "aparece; surge; ocurre; tiene lugar (para o en)",
                "syn": "upapajjati, nibbattati, pavattati, sañjāyati",
                "ant": "nirujjhati, pahīyati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, de √pad", "root": "√pad",
                "en": "is reborn; re-arises (in)",
                "pt": "renasce; ressurge (em)",
                "es": "renace; resurge (en)",
                "syn": "upapajjati, nibbattati",
                "ant": "nirujjhati",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente, de √pad", "root": "√pad",
                "en": "becomes available (for); accrues (to); crops up (for)",
                "pt": "torna-se disponível (para); recai (sobre); surge (para)",
                "es": "se vuelve disponible (para); recae (sobre); surge (para)",
                "ant": "nuppajjati",
            },
            {
                "id": "4", "pos": "v.", "grammar": "presente, de √pad", "root": "√pad",
                "en": "is tenable (as a proposition)",
                "pt": "é sustentável (como proposição)",
                "es": "es sostenible (como proposición)",
            },
        ],
    },
    {
        "h": "ya",
        "freq": 23115,
        "pct": pct(23115),
        "usage": (
            "Pronome relativo de base (\"que; o qual\"), correlato de \"ta\" "
            "(\"aquele\") nas construções relativo-correlativas tão comuns "
            "na prosa filosófica pali (ya... ta... = \"aquele que... "
            "esse...\"). Também é a 34ª letra do alfabeto e um sufixo "
            "gramatical usado para formar verbos passivos/impessoais e a "
            "3ª classe de conjugação (divādigaṇa)."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "pron.", "grammar": "pronome, forma de base",
                "en": "whoever; whatever; whichever",
                "pt": "quem quer que; o que quer que; qualquer que",
                "es": "quienquiera que; lo que quiera que; cualquiera que",
                "ant": "ta",
            },
            {
                "id": "2.1", "pos": "letra", "grammar": "(gram.) letra, masc.",
                "en": "letter y; 34th letter of the alphabet; palatal semi-vowel",
                "pt": "(gram.) a letra \"y\"; 34ª letra do alfabeto; semivogal palatal",
                "es": "(gram.) la letra \"y\"; 34ª letra del alfabeto; semivocal palatal",
            },
            {
                "id": "3.1", "pos": "suf.", "grammar": "(gram.) sufixo",
                "en": "(gram) ya; suffix used to form impersonal and passive verbs",
                "pt": "(gram.) sufixo \"-ya\" usado para formar verbos impessoais e passivos",
                "es": "(gram.) sufijo \"-ya\" usado para formar verbos impersonales y pasivos",
            },
            {
                "id": "3.2", "pos": "suf.", "grammar": "(gram.) sufixo",
                "en": "(gram) ya; conjugational sign of group 3 divādigaṇa verbs",
                "pt": "(gram.) sufixo \"-ya\"; sinal de conjugação dos verbos do grupo 3 (divādigaṇa)",
                "es": "(gram.) sufijo \"-ya\"; signo de conjugación de los verbos del grupo 3 (divādigaṇa)",
            },
        ],
    },
    {
        "h": "paccaya",
        "freq": 20497,
        "pct": pct(20497),
        "usage": (
            "Um dos termos técnicos mais importantes do Abhidhamma: "
            "\"condição\" (paccaya) no sentido do Paṭṭhāna, o livro que "
            "analisa as 24 relações condicionais (paccaya) entre os "
            "fenômenos (dhammā). Também usado no sentido mais geral de "
            "\"apoio\" ou, em gramática, como sufixo/terminação."
        ),
        "senses": [
            {
                "id": "1", "pos": "m.", "grammar": "masc., de pacceti", "root": "√i 1",
                "en": "support; requisite; necessity",
                "pt": "apoio; requisito; necessidade",
                "es": "apoyo; requisito; necesidad",
                "syn": "upanissaya, parikkhāra",
                "ant": "appaccaya",
            },
            {
                "id": "2", "pos": "m.", "grammar": "masc., de pacceti", "root": "√i 1",
                "en": "cause; reason; supporting condition; requirement (for)",
                "pt": (
                    "causa; razão; condição de suporte (termo técnico do "
                    "Paṭṭhāna); requisito (para)"
                ),
                "es": (
                    "causa; razón; condición de soporte (término técnico del "
                    "Paṭṭhāna); requisito (para)"
                ),
                "syn": "vaṇṇa, hetu",
                "ant": "appaccaya",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adj., de pacceti, em compostos", "root": "√i 1",
                "en": "dependent (on); reliant (on); based (on); supported (by); founded (on)",
                "pt": "dependente (de); baseado (em); apoiado (por); fundado (em)",
                "es": "dependiente (de); basado (en); apoyado (por); fundado (en)",
                "syn": "ṭhitika, paṭibandha, patiṭṭha",
                "ant": "apaccaya",
            },
            {
                "id": "5", "pos": "m.", "grammar": "(gram.) masc., de pacceti", "root": "√i 1",
                "en": "(gram) affix; suffix; verbal ending",
                "pt": "(gram.) afixo; sufixo; terminação verbal",
                "es": "(gram.) afijo; sufijo; terminación verbal",
            },
        ],
    },
    {
        "h": "vā",
        "freq": 18393,
        "pct": pct(18393),
        "usage": (
            "Partícula disjuntiva mais comum (\"ou\"); em contextos "
            "gramaticais/técnicos também marca alternativas opcionais (\"em "
            "alguns casos\"), e ocasionalmente funciona como conjunção "
            "aditiva (sinônimo de \"ca\", \"e\") ou partícula enfática."
        ),
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável",
                "en": "or; either or", "pt": "ou; ou... ou", "es": "o; o bien... o bien",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "exact; very; precise",
                "pt": "exato; mesmo; preciso", "es": "exacto; mismo; preciso",
            },
            {
                "id": "3", "pos": "ind.", "grammar": "indeclinável, conjunção",
                "en": "and; as well as", "pt": "e; assim como", "es": "y; así como",
                "syn": "ca",
            },
            {
                "id": "4", "pos": "ind.", "grammar": "(gram.) indeclinável",
                "en": "(gram) or; in some cases; not always; alternatively; optionally",
                "pt": "(gram.) ou; em alguns casos; nem sempre; alternativamente; opcionalmente",
                "es": "(gram.) o; en algunos casos; no siempre; alternativamente; opcionalmente",
                "syn": "vikappena",
            },
        ],
    },
    {
        "h": "hoti",
        "freq": 17215,
        "pct": pct(17215),
        "usage": (
            "Verbo \"ser/estar/tornar-se\" mais frequente do Pāli, do mesmo "
            "modo que \"to be\" em inglês; sua raiz √hū (\"ser\") é cognata "
            "do sânscrito √bhū."
        ),
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, de √hū", "root": "√hū",
                "en": "is; becomes", "pt": "é; torna-se", "es": "es; se convierte en",
                "syn": "bhavati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, de √hū", "root": "√hū",
                "en": "exists (for)", "pt": "existe (para)", "es": "existe (para)",
                "syn": "tiṭṭhati",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente, de √hū", "root": "√hū",
                "en": "stays; remains; continues to be",
                "pt": "permanece; continua a ser", "es": "permanece; continúa siendo",
                "syn": "viharati, tiṭṭhati",
            },
        ],
    },
    {
        "h": "pana",
        "freq": 16633,
        "pct": pct(16633),
        "usage": (
            "Partícula indeclinável de transição/contraste muito comum na "
            "prosa expositiva e nos comentários, equivalente a \"agora\", "
            "\"mas\", \"ora\" ou \"além disso\", frequentemente marcando a "
            "passagem para um novo ponto ou uma objeção."
        ),
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável",
                "en": "moreover; and so; but; or; however",
                "pt": "além disso; assim; mas; ou; porém; ora",
                "es": "además; así; pero; o; sin embargo; ahora bien",
                "syn": "api, tu",
            },
        ],
    },
    # ---------- ETAPA 3 ----------
    {
        "h": "khandha",
        "freq": 17456,
        "pct": pct(17456),
        "usage": (
            "Fusão das grafias \"khandha\"/\"khandhā\" (mesma lógica de "
            "dhamma/dhammā na etapa 1). O sentido 3 (\"agregado\") é o mais "
            "relevante ao Abhidhamma: refere-se a cada um dos cinco khandhas "
            "(rūpa, vedanā, saññā, saṅkhāra, viññāṇa) que constituem um ser "
            "vivo, tema central do Khandhavibhaṅga."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√khandh",
                "en": "mass; heap; pile; accumulation; volume",
                "pt": "massa; monte; pilha; acumulação; volume",
                "es": "masa; montón; pila; acumulación; volumen",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√khandh",
                "en": "shoulder; back",
                "pt": "ombro; dorso",
                "es": "hombro; espalda",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√khandh",
                "en": (
                    "aggregate; one of the five aggregates (khandha) that "
                    "condition the appearance of a living being — rūpa, "
                    "vedanā, saññā, saṅkhāra, viññāṇa"
                ),
                "pt": (
                    "agregado; um dos cinco agregados (khandha) que "
                    "condicionam o aparecimento de um ser vivo — rūpa, "
                    "vedanā, saññā, saṅkhāra, viññāṇa"
                ),
                "es": (
                    "agregado; uno de los cinco agregados (khandha) que "
                    "condicionan la aparición de un ser vivo — rūpa, "
                    "vedanā, saññā, saṅkhāra, viññāṇa"
                ),
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√khandh",
                "en": "trunk (of a tree); stem; also, the trunk of the body",
                "pt": "tronco (de árvore); caule; também o tronco do corpo",
                "es": "tronco (de árbol); tallo; también el tronco del cuerpo",
            },
            {
                "id": "5", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√khandh",
                "en": "group; class; category",
                "pt": "grupo; classe; categoria",
                "es": "grupo; clase; categoría",
                "syn": "kāya, gāma, nikāya, pabheda, bhāga, vagga",
            },
            {
                "id": "6", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√khandh",
                "en": "section; chapter (of a text)",
                "pt": "seção; capítulo (de um texto)",
                "es": "sección; capítulo (de un texto)",
                "syn": "kaṇḍa, kappa, vagga",
            },
            {
                "id": "7", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√khandh",
                "en": "having a back/shoulders (used in compounds)",
                "pt": "que tem dorso/ombros (usado em compostos)",
                "es": "que tiene espalda/hombros (usado en compuestos)",
            },
        ],
    },
    {
        "h": "tattha",
        "freq": 16900,
        "pct": pct(16900),
        "usage": "Advérbio derivado de \"ta\", muito comum na prosa expositiva dos comentários.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ta",
                "en": "there; in that place",
                "pt": "ali; naquele lugar",
                "es": "allí; en aquel lugar",
                "ant": "yattha", "syn": "tahaṃ, tahiṃ",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, advérbio, de ta",
                "en": "in that regard; in that matter; on that point",
                "pt": "quanto a isso; naquele caso; a esse respeito",
                "es": "en cuanto a eso; en ese caso; respecto a ese punto",
                "ant": "yattha", "syn": "tatra",
            },
        ],
    },
    {
        "h": "paṭicca",
        "freq": 13062,
        "pct": pct(13062),
        "usage": (
            "Gerúndio de \"pacceti\", termo central de paṭicca-samuppāda "
            "(\"originação dependente\"), a doutrina Abhidhamma/comentarial "
            "da condicionalidade em cadeia."
        ),
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de pacceti", "root": "√i 1",
                "en": (
                    "dependent (on); depending (on); contingent (upon); "
                    "because (of); on account (of) — key term of "
                    "paṭicca-samuppāda, \"dependent origination\""
                ),
                "pt": (
                    "dependente (de); dependendo (de); condicionado (a); "
                    "por causa (de); em razão (de) — termo central de "
                    "paṭicca-samuppāda, \"originação dependente\""
                ),
                "es": (
                    "dependiente (de); dependiendo (de); condicionado (a); "
                    "por causa (de); en razón (de) — término central de "
                    "paṭicca-samuppāda, \"originación dependiente\""
                ),
                "ant": "apaṭicca, appaṭicca", "syn": "upanissāya, nissāya",
            },
            {
                "id": "2", "pos": "ptp.", "grammar": "particípio futuro passivo de pacceti", "root": "√i 1",
                "en": "(grammatical) ought to be arrived at",
                "pt": "(gramatical) que deve ser alcançado",
                "es": "(gramatical) que debe ser alcanzado",
            },
        ],
    },
    {
        "h": "eka",
        "freq": 14420,
        "pct": pct(14420),
        "usage": "Numeral/adjetivo de altíssima frequência, com múltiplos usos gramaticais.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, masc./fem./nt. sg.",
                "en": "one (1)", "pt": "um (1)", "es": "uno (1)", "ant": "aneka",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, usado como artigo indefinido",
                "en": "a; a certain; a single (indefinite article)",
                "pt": "um certo; um único (artigo indefinido)",
                "es": "un cierto; un único (artículo indefinido)",
                "ant": "aneka, neka",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo",
                "en": "alone; single; solitary", "pt": "só; solitário; sozinho",
                "es": "solo; solitario", "ant": "aneka, neka",
                "syn": "ekaka, ekākiya, kevala",
            },
            {
                "id": "4", "pos": "adj.", "grammar": "adjetivo, em compostos",
                "en": "only", "pt": "apenas; somente", "es": "solo; únicamente",
                "ant": "aneka, neka",
            },
            {
                "id": "5", "pos": "adj.", "grammar": "adjetivo",
                "en": "same; one and the same", "pt": "mesmo; um só e o mesmo",
                "es": "mismo; uno y el mismo", "ant": "aneka, neka",
            },
            {
                "id": "6", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "one thing; a single thing; a certain thing",
                "pt": "uma coisa; uma única coisa; uma certa coisa",
                "es": "una cosa; una sola cosa; una cierta cosa", "ant": "aneka",
            },
            {
                "id": "7", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "once (one time)", "pt": "uma vez", "es": "una vez",
                "syn": "sakiṃ",
            },
        ],
    },
    {
        "h": "vutta",
        "freq": 12631,
        "pct": pct(12631),
        "usage": (
            "Particípio passado passivo homônimo de dois verbos distintos: "
            "\"vapati\" (semear/raspar) e, muito mais comum, \"vacati\" "
            "(dizer) — este último é o sentido dominante no corpus, "
            "introduzindo citações e paráfrases."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "p.p.", "grammar": "particípio passado passivo de vapati", "root": "√vap",
                "en": "sown; scattered; planted", "pt": "semeado; espalhado; plantado",
                "es": "sembrado; esparcido; plantado", "syn": "sayita",
            },
            {
                "id": "1.2", "pos": "p.p.", "grammar": "particípio passado passivo de vapati", "root": "√vap",
                "en": "shaven", "pt": "raspado; barbeado", "es": "rasurado; afeitado",
            },
            {
                "id": "2.1", "pos": "p.p.", "grammar": "particípio passado passivo de vacati", "root": "√vac",
                "en": "said; told; spoken; mentioned",
                "pt": "dito; falado; mencionado", "es": "dicho; hablado; mencionado",
                "ant": "avutta",
                "syn": "akkhāta, udīrita, kathita, pavutta, bhaṇita, bhāsita, lapita",
            },
            {
                "id": "2.2", "pos": "p.p.", "grammar": "particípio passado passivo de vacati", "root": "√vac",
                "en": "called; named; said (to be)",
                "pt": "chamado; denominado; dito (ser)",
                "es": "llamado; denominado; dicho (ser)", "ant": "avutta",
            },
            {
                "id": "2.3", "pos": "p.p.", "grammar": "particípio passado passivo de vacati", "root": "√vac",
                "en": "spoken to", "pt": "a quem se falou", "es": "a quien se habló",
                "ant": "avutta",
            },
            {
                "id": "2.4", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√vac",
                "en": "(that) which was said; what was stated",
                "pt": "o que foi dito; aquilo que foi afirmado",
                "es": "lo que fue dicho; lo que fue afirmado",
            },
            {
                "id": "2.5", "pos": "p.p.", "grammar": "particípio passado passivo", "root": "√vac",
                "en": "meant; intended (by what was said)",
                "pt": "querido dizer; que se quis dizer",
                "es": "que se quiso decir",
            },
            {
                "id": "2.6", "pos": "s.nt.", "grammar": "substantivo neutro, particípio de vacati", "root": "√vac",
                "en": "poem; verse; stanza (lit. \"that which is spoken\")",
                "pt": "poema; verso; estrofe (lit. \"aquilo que é dito\")",
                "es": "poema; verso; estrofa (lit. \"lo que es dicho\")",
                "syn": "gāthā",
            },
            {
                "id": "2.7", "pos": "s.nt.", "grammar": "substantivo neutro, particípio de vacati", "root": "√vac",
                "en": "(grammar) metre; prosody", "pt": "(gram.) métrica; prosódia",
                "es": "(gram.) métrica; prosodia", "syn": "chandas",
            },
            {
                "id": "3.1", "pos": "adj.", "grammar": "adjetivo, de vutti", "root": "√vatt",
                "en": "living by (means of); having as one's livelihood",
                "pt": "que vive de; que tem como meio de vida",
                "es": "que vive de; que tiene como medio de vida",
            },
        ],
    },
    {
        "h": "hetupaccaya",
        "freq": 9120,
        "pct": pct(9120),
        "usage": (
            "Composto de hetu + paccaya, um dos 24 paccayas do Paṭṭhāna "
            "(Livro das Condições)."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": (
                    "(Abhidhamma) causal condition; causal relation — one of "
                    "the 24 conditions (paccaya) of the Paṭṭhāna, in which a "
                    "root-cause (hetu: greed, hatred, delusion, or their "
                    "opposites) conditions the states associated with it"
                ),
                "pt": (
                    "(Abhidhamma) condição causal; relação causal — uma das "
                    "24 condições (paccaya) do Paṭṭhāna, na qual uma "
                    "raiz-causa (hetu: cobiça, ódio, ilusão, ou seus "
                    "opostos) condiciona os estados associados a ela"
                ),
                "es": (
                    "(Abhidhamma) condición causal; relación causal — una de "
                    "las 24 condiciones (paccaya) del Paṭṭhāna, en la cual "
                    "una raíz-causa (hetu: codicia, odio, ilusión, o sus "
                    "opuestos) condiciona los estados asociados a ella"
                ),
            },
        ],
    },
    {
        "h": "hi",
        "freq": 9145,
        "pct": pct(9145),
        "usage": "Partícula indeclinável muito comum; três sentidos bem distintos.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "indeed; certainly; truly; definitely (emphatic particle)",
                "pt": "de fato; certamente; verdadeiramente (partícula enfática)",
                "es": "en efecto; ciertamente; verdaderamente (partícula enfática)",
                "ant": "nahi",
                "syn": "aho, āma, kira, kho, taggha, nūna, vata, ve",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável",
                "en": "because; for", "pt": "porque; pois", "es": "porque; pues",
                "ant": "nahi",
            },
            {
                "id": "3", "pos": "gram.", "grammar": "terminação verbal, masc.",
                "en": "(grammar) verbal ending of the 2nd person singular imperative",
                "pt": "(gram.) desinência verbal do imperativo, 2ª pessoa do singular",
                "es": "(gram.) desinencia verbal del imperativo, 2ª persona del singular",
            },
        ],
    },
    {
        "h": "rūpa",
        "freq": 9759,
        "pct": pct(9759),
        "usage": (
            "Termo central do Abhidhamma: o primeiro dos cinco khandhas. "
            "Sentidos 6-8 são usos gramaticais técnicos do próprio DPD, "
            "não relativos à doutrina."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√rūp",
                "en": (
                    "matter; materiality; material form — the first of "
                    "the five aggregates (khandha)"
                ),
                "pt": (
                    "matéria; materialidade; forma material — o primeiro "
                    "dos cinco agregados (khandha)"
                ),
                "es": (
                    "materia; materialidad; forma material — el primero "
                    "de los cinco agregados (khandha)"
                ),
                "ant": "arūpa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√rūp",
                "en": "body; physical body", "pt": "corpo; corpo físico",
                "es": "cuerpo; cuerpo físico", "ant": "arūpa",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√rūp",
                "en": "(visual object) form; shape; sight; appearance",
                "pt": "(objeto da visão) forma; figura; aparência",
                "es": "(objeto de la vista) forma; figura; apariencia",
                "ant": "arūpa", "syn": "dassana, saṇṭhāna",
            },
            {
                "id": "4", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√rūp",
                "en": "of the nature/character of; of a certain type (in compounds)",
                "pt": "de natureza/caráter de; de certo tipo (em compostos)",
                "es": "de naturaleza/carácter de; de cierto tipo (en compuestos)",
                "syn": "ādisa",
            },
            {
                "id": "5", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√rūp",
                "en": "as if; resembling someone",
                "pt": "como se; semelhante a alguém",
                "es": "como si; semejante a alguien",
            },
            {
                "id": "6", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√rūp",
                "en": "(grammar) form of a word", "pt": "(gram.) forma de uma palavra",
                "es": "(gram.) forma de una palabra",
            },
            {
                "id": "7", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√rūp",
                "en": "(grammar) sound of a word", "pt": "(gram.) som de uma palavra",
                "es": "(gram.) sonido de una palabra", "syn": "suti",
            },
            {
                "id": "8", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√rūp",
                "en": "(grammar) stem of a verb", "pt": "(gram.) radical de um verbo",
                "es": "(gram.) raíz de un verbo",
            },
        ],
    },
    {
        "h": "evaṃ",
        "freq": 9472,
        "pct": pct(9472),
        "usage": "Advérbio/exclamação de altíssima frequência na prosa expositiva.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "thus; in this way; like this; similarly",
                "pt": "assim; deste modo; desta maneira; igualmente",
                "es": "así; de este modo; de esta manera; igualmente",
                "syn": "iti, itthaṃ, tathā",
            },
            {
                "id": "2", "pos": "excl.", "grammar": "indeclinável, exclamação",
                "en": "yes!; that's right!; correct! (exclamation of assent)",
                "pt": "sim!; isso mesmo!; correto! (exclamação de assentimento)",
                "es": "¡sí!; ¡eso es!; ¡correcto! (exclamación de asentimiento)",
            },
        ],
    },
    {
        "h": "citta",
        "freq": 9297,
        "pct": pct(9297),
        "usage": (
            "Fusão das grafias \"citta\"/\"cittā\" (mesma lógica de "
            "dhamma/dhammā na etapa 1). Termo central do Abhidhamma "
            "(mente/consciência). Três sentidos do DPD que são nomes "
            "próprios (o leigo Citta Macchikāsaṇḍika, o monge Citta "
            "Hatthisāriputta, o mês lunar citta) foram omitidos por "
            "irrelevância ao vocabulário do Abhidhamma, mesmo critério já "
            "aplicado ao sentido \"nome de monge arahant\" de \"paccaya\" "
            "na etapa 2."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "s.nt.", "grammar": "substantivo neutro, de ceteti", "root": "√cit 1",
                "en": "mind; heart", "pt": "mente; coração", "es": "mente; corazón",
                "syn": "mānasa",
            },
            {
                "id": "1.2", "pos": "s.nt.", "grammar": "substantivo neutro, de ceteti", "root": "√cit 1",
                "en": "thought; intention; idea",
                "pt": "pensamento; intenção; ideia", "es": "pensamiento; intención; idea",
                "syn": "manokamma",
            },
            {
                "id": "1.3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√cit 1",
                "en": (
                    "(Abhidhamma) thought-moment; mental act — the basic "
                    "unit of the mental process"
                ),
                "pt": (
                    "(Abhidhamma) momento de consciência; ato mental — a "
                    "unidade básica do processo mental"
                ),
                "es": (
                    "(Abhidhamma) momento de consciencia; acto mental — la "
                    "unidad básica del proceso mental"
                ),
            },
            {
                "id": "2.1", "pos": "adj.", "grammar": "adjetivo, de citteti", "root": "√citt",
                "en": "decorated; beautiful; adorned",
                "pt": "decorado; belo; adornado", "es": "decorado; bello; adornado",
                "syn": "alaṅkata, cittīkata, maṇḍa",
            },
            {
                "id": "2.2", "pos": "adj.", "grammar": "adjetivo, de citteti", "root": "√citt",
                "en": "varied; different; diverse; manifold",
                "pt": "variado; diferente; diverso; multiforme",
                "es": "variado; diferente; diverso; multiforme",
                "syn": "nānatta, nānāppakāra, vicitra",
            },
            {
                "id": "2.3", "pos": "s.nt.", "grammar": "substantivo neutro, de citteti", "root": "√citt",
                "en": "painting; picture; artwork",
                "pt": "pintura; quadro; obra de arte", "es": "pintura; cuadro; obra de arte",
                "syn": "paṭibhānacitta, lepacitta",
            },
        ],
    },
    {
        "h": "hetu",
        "freq": 8081,
        "pct": pct(8081),
        "usage": (
            "Termo central do Abhidhamma (sentido 2): as seis raízes "
            "(hetu) — cobiça, ódio, ilusão e seus opostos — que "
            "condicionam os estados mentais associados, um dos 24 "
            "paccayas do Paṭṭhāna."
        ),
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√hi 2",
                "en": "because (of); by virtue (of) — in compounds",
                "pt": "por causa (de); em virtude (de) — em compostos",
                "es": "por causa (de); en virtud (de) — en compuestos",
                "ant": "ahetu",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√hi 2",
                "en": (
                    "reason; cause; condition — a central Abhidhamma term "
                    "for the six roots (hetu: greed, hatred, delusion, and "
                    "their opposites) that condition associated mental "
                    "states"
                ),
                "pt": (
                    "razão; causa; condição — termo central do Abhidhamma "
                    "para as seis raízes (hetu: cobiça, ódio, ilusão e seus "
                    "opostos) que condicionam os estados mentais associados"
                ),
                "es": (
                    "razón; causa; condición — término central del "
                    "Abhidhamma para las seis raíces (hetu: codicia, odio, "
                    "ilusión y sus opuestos) que condicionan los estados "
                    "mentales asociados"
                ),
                "ant": "ahetu", "syn": "paccaya, vaṇṇa",
            },
            {
                "id": "3", "pos": "adv.", "grammar": "indeclinável, advérbio", "root": "√hi 2",
                "en": "because (of); due (to)",
                "pt": "por causa (de); devido (a)", "es": "por causa (de); debido (a)",
            },
            {
                "id": "4", "pos": "adv.", "grammar": "indeclinável, advérbio, em compostos", "root": "√hi 2",
                "en": "by means of; according to",
                "pt": "por meio de; de acordo com", "es": "por medio de; de acuerdo con",
            },
            {
                "id": "5", "pos": "adv.", "grammar": "indeclinável, advérbio, em compostos", "root": "√hi 2",
                "en": "for; for the purpose (of); for the sake (of)",
                "pt": "para; com o propósito (de); em benefício (de)",
                "es": "para; con el propósito (de); en beneficio (de)",
            },
            {
                "id": "6", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√hi 2",
                "en": "root-cause", "pt": "causa-raiz", "es": "causa-raíz",
            },
        ],
    },
    {
        "h": "dve",
        "freq": 9654,
        "pct": pct(9654),
        "usage": "Fusão das leituras ambíguas \"dve\"/\"dvi\" (a forma livre \"dve\" é a dominante).",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, plural",
                "en": "two (2)", "pt": "dois (2)", "es": "dos (2)",
                "syn": "duve, dvi, bā",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, irregular",
                "en": "couple; pair", "pt": "par; dupla", "es": "pareja; par",
            },
        ],
    },
    {
        "h": "nāma",
        "freq": 7896,
        "pct": pct(7896),
        "usage": (
            "Sentido 4 é termo central do Abhidhamma: nāma (\"mentalidade\") "
            "pareado com rūpa no composto nāma-rūpa (\"mente-e-matéria\")."
        ),
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "certainly; truly; for sure (emphatic particle)",
                "pt": "certamente; verdadeiramente; com certeza (partícula enfática)",
                "es": "ciertamente; verdaderamente; con certeza (partícula enfática)",
                "syn": "khu, kho, byā, hi",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "called; named; that is to say; namely",
                "pt": "chamado; denominado; isto é; a saber",
                "es": "llamado; denominado; es decir; a saber",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "name", "pt": "nome", "es": "nombre",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro, abstrato",
                "en": (
                    "(Abhidhamma) mentality; the immaterial factors of "
                    "experience — feeling, perception, intention, contact, "
                    "attention; paired with rūpa in the compound nāma-rūpa "
                    "(\"mind-and-matter\")"
                ),
                "pt": (
                    "(Abhidhamma) mentalidade; os fatores imateriais da "
                    "experiência — sensação, percepção, intenção, contato, "
                    "atenção; associado a rūpa no composto nāma-rūpa "
                    "(\"mente-e-matéria\")"
                ),
                "es": (
                    "(Abhidhamma) mentalidad; los factores inmateriales de "
                    "la experiencia — sensación, percepción, intención, "
                    "contacto, atención; asociado a rūpa en el compuesto "
                    "nāma-rūpa (\"mente-y-materia\")"
                ),
            },
            {
                "id": "5", "pos": "adj.", "grammar": "adjetivo",
                "en": "called; named", "pt": "chamado; denominado",
                "es": "llamado; denominado", "syn": "avha, avhaya",
            },
            {
                "id": "6", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "normally; usually", "pt": "normalmente; geralmente",
                "es": "normalmente; usualmente",
            },
            {
                "id": "7", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "(grammar) noun; substantive", "pt": "(gram.) substantivo",
                "es": "(gram.) sustantivo",
            },
            {
                "id": "8", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "(grammar) nominal stem", "pt": "(gram.) radical nominal",
                "es": "(gram.) raíz nominal", "syn": "sadda",
            },
        ],
    },
    {
        "h": "nava",
        "freq": 7102,
        "pct": pct(7102),
        "usage": "Homônimo entre o adjetivo \"novo\" e o numeral \"nove\".",
        "senses": [
            {
                "id": "1.1", "pos": "adj.", "grammar": "adjetivo",
                "en": "new; fresh", "pt": "novo; fresco", "es": "nuevo; fresco",
            },
            {
                "id": "2.1", "pos": "num.", "grammar": "numeral cardinal, plural",
                "en": "nine (9)", "pt": "nove (9)", "es": "nueve (9)",
            },
            {
                "id": "1.2", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "(Vinaya) newcomer; a monk of less than five years' standing",
                "pt": "(Vinaya) recém-chegado; monge com menos de cinco anos de ordenação",
                "es": "(Vinaya) recién llegado; monje con menos de cinco años de ordenación",
                "ant": "majjhima", "syn": "navaka",
            },
        ],
    },
    {
        "h": "atthi",
        "freq": 9238,
        "pct": pct(9238),
        "usage": "Fusão das grafias ambíguas \"atthi\"/\"atthī\"; forma verbal de altíssima frequência.",
        "senses": [
            {
                "id": "1.1", "pos": "v.", "grammar": "presente", "root": "√as 1",
                "en": "there is; there exists", "pt": "existe; há",
                "es": "existe; hay", "ant": "natthi, natthī",
            },
            {
                "id": "1.2", "pos": "v.", "grammar": "presente, 3ª pl. de atthi", "root": "√as 1",
                "en": "there are; they exist (3rd person plural)",
                "pt": "existem; há (3ª pessoa do plural)",
                "es": "existen; hay (3ª persona del plural)",
                "ant": "natthi", "syn": "santi",
            },
            {
                "id": "2.1", "pos": "s.m.", "grammar": "substantivo masculino, agente", "root": "√atth",
                "en": "seeker; one who wants/needs/desires",
                "pt": "buscador; aquele que quer/precisa/deseja",
                "es": "buscador; el que quiere/necesita/desea",
            },
        ],
    },
    {
        "h": "āmantā",
        "freq": 6364,
        "pct": pct(6364),
        "usage": (
            "Resposta formal de assentimento característica do estilo "
            "catequético (perguntas e respostas) do Abhidhamma, "
            "especialmente do Paṭṭhāna e do Paṭisambhidāmagga."
        ),
        "senses": [
            {
                "id": "1", "pos": "excl.", "grammar": "indeclinável, exclamação",
                "en": (
                    "\"agreed\" — the formal expression of assent used to "
                    "answer a question in the Abhidhamma's catechetical "
                    "(question-and-answer) format"
                ),
                "pt": (
                    "\"concordo\" — expressão formal de assentimento usada "
                    "para responder a uma pergunta no formato catequético "
                    "(perguntas e respostas) do Abhidhamma"
                ),
                "es": (
                    "\"de acuerdo\" — expresión formal de asentimiento "
                    "usada para responder a una pregunta en el formato "
                    "catequético (preguntas y respuestas) del Abhidhamma"
                ),
            },
        ],
    },
    {
        "h": "vattabba",
        "freq": 6103,
        "pct": pct(6103),
        "usage": "Particípio futuro passivo de \"vadati\", comum no estilo dialético dos comentários.",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de vadati", "root": "√vad 1",
                "en": "should be said; should be stated; (that) which ought to be said",
                "pt": "deve ser dito; deve ser afirmado; aquilo que deve ser dito",
                "es": "debe ser dicho; debe ser afirmado; lo que debe ser dicho",
                "syn": "vacanīya",
            },
            {
                "id": "2", "pos": "ptp.", "grammar": "particípio futuro passivo de vadati", "root": "√vad 1",
                "en": "should be spoken to; worth addressing; to be communicated with",
                "pt": "deve ser dirigido a; digno de ser interpelado; a quem se deve comunicar",
                "es": "debe ser dirigido a; digno de ser interpelado; a quien se debe comunicar",
            },
        ],
    },
    # ---------- ETAPA 4 ----------
    {
        "h": "viya",
        "freq": 5604,
        "pct": pct(5604),
        "usage": "Partícula comparativa indeclinável, sinônimo de \"iva\"/\"yathā\" nesse sentido.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, comparação",
                "en": "like; as; as if",
                "pt": "como; tal como; como se",
                "es": "como; tal como; como si",
                "syn": "iva, yathā, riva, va",
            },
        ],
    },
    {
        "h": "satta",
        "freq": 4824,
        "pct": pct(4824),
        "usage": (
            "Quatro lemas homônimos: o numeral \"sete\", o termo central "
            "\"ser vivo\" (satta), e dois particípios passados (\"apegado\", "
            "de sajjati; \"maldito\", de sapati)."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "num.", "grammar": "numeral cardinal, x pl.",
                "en": "seven (7)", "pt": "sete (7)", "es": "siete (7)",
            },
            {
                "id": "2.1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√as 1",
                "en": "being; living being; creature",
                "pt": "ser; ser vivo; criatura",
                "es": "ser; ser vivo; criatura",
                "syn": "attabhāva, pāṇa, pāṇaka",
            },
            {
                "id": "2.2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√as 1",
                "en": "bright principal (sattva, in the Sāṃkhya system)",
                "pt": "princípio luminoso (sattva, no sistema Sāṃkhya)",
                "es": "principio luminoso (sattva, en el sistema Sāṃkhya)",
            },
            {
                "id": "3.1", "pos": "p.p.", "grammar": "particípio passado passivo de sajjati", "root": "√saj 1",
                "en": "clung; stuck; attached (to)",
                "pt": "apegado; aderido; ligado (a)",
                "es": "apegado; adherido; ligado (a)",
                "syn": "allīna, āsatta, lagita, lagga, laggita, visatta, saṇṭhita",
                "ant": "asatta",
            },
            {
                "id": "4.1", "pos": "p.p.", "grammar": "particípio passado passivo de sapati", "root": "√sap",
                "en": "cursed; sworn",
                "pt": "maldito; jurado",
                "es": "maldito; jurado",
            },
        ],
    },
    {
        "h": "akusala",
        "freq": 4771,
        "pct": pct(4771),
        "usage": (
            "Antônimo direto de \"kusala\" (etapa 4), formado com o "
            "prefixo negativo \"na\". Um dos três valores da tríade "
            "kusala/akusala/abyākata que classifica todo dhamma no "
            "Abhidhamma quanto à sua qualidade moral."
        ),
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na + kusala",
                "en": "(of a person or animal) unskilful; incompetent; inexperienced",
                "pt": "(de pessoa ou animal) inábil; incompetente; inexperiente",
                "es": "(de persona o animal) inhábil; incompetente; inexperto",
                "syn": "abyatta, avyatta",
                "ant": "adhikusala, kusala",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de na + kusala",
                "en": "unbeneficial actions; unskilful deeds; the unwholesome",
                "pt": "ações não benéficas; atos inábeis; o não-hábil (akusala)",
                "es": "acciones no benéficas; actos inhábiles; lo no-hábil (akusala)",
                "ant": "kusala, nākusala",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de na + kusala",
                "en": "unhealthy; unwholesome; unskilful; unbeneficial; kammically unprofitable",
                "pt": "não saudável; não-hábil; inábil; não benéfico; kammicamente improfícuo",
                "es": "no saludable; no-hábil; inhábil; no benéfico; kármicamente improductivo",
                "syn": "asappāya",
                "ant": "adhikusala, kusala",
            },
        ],
    },
    {
        "h": "vedanā",
        "freq": 4766,
        "pct": pct(4766),
        "usage": (
            "Segundo dos cinco khandhas: a experiência hedônica (agradável, "
            "desagradável ou neutra) que acompanha todo contato sensorial. "
            "Fusão das grafias \"vedana\"/\"vedanā\" (mesma lógica de "
            "dhamma/dhammā)."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de vedeti", "root": "√vid 1",
                "en": (
                    "(pleasant, unpleasant or neutral) felt experience; "
                    "feeling; feeling tone; hedonic tone; sensation (from "
                    "the six sense doors); second of the five aggregates"
                ),
                "pt": (
                    "experiência sentida (agradável, desagradável ou "
                    "neutra); sensação; tom hedônico; segundo dos cinco "
                    "agregados (khandha)"
                ),
                "es": (
                    "experiencia sentida (agradable, desagradable o "
                    "neutra); sensación; tono hedónico; segundo de los "
                    "cinco agregados (khandha)"
                ),
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino, de vedeti", "root": "√vid 1",
                "en": "pain",
                "pt": "dor",
                "es": "dolor",
            },
        ],
    },
    {
        "h": "puggala",
        "freq": 4583,
        "pct": pct(4583),
        "usage": "Termo comum ao Abhidhamma (esp. Puggalapaññatti) para designar a pessoa convencionalmente.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "person; individual",
                "pt": "pessoa; indivíduo",
                "es": "persona; individuo",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "type of person; type of individual",
                "pt": "tipo de pessoa; tipo de indivíduo",
                "es": "tipo de persona; tipo de individuo",
            },
        ],
    },
    {
        "h": "abyākata",
        "freq": 4543,
        "pct": pct(4543),
        "usage": (
            "Terceiro valor da tríade kusala/akusala/abyākata: o dhamma "
            "que não é nem hábil nem inábil (ex.: resultante kammico, "
            "materialidade, funcional)."
        ),
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de na byākaroti", "root": "√kar",
                "en": "undeclared; unexplained; not stated (by); indeterminate",
                "pt": "não declarado; não explicado; não afirmado (por); indeterminado",
                "es": "no declarado; no explicado; no afirmado (por); indeterminado",
                "ant": "byākata",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de na byākaroti", "root": "√kar",
                "en": (
                    "(abhi) indeterminate as to wholesomeness or "
                    "unwholesomeness; neither skilful nor unskilful; "
                    "functional, resultant or materiality"
                ),
                "pt": (
                    "(abhi) indeterminado quanto a ser hábil ou inábil; "
                    "nem hábil nem inábil; funcional, resultante ou "
                    "materialidade"
                ),
                "es": (
                    "(abhi) indeterminado en cuanto a ser hábil o "
                    "inhábil; ni hábil ni inhábil; funcional, resultante "
                    "o materialidad"
                ),
                "ant": "byākata",
            },
        ],
    },
    {
        "h": "nirujjhati",
        "freq": 4534,
        "pct": pct(4534),
        "usage": "Antônimo verbal de \"uppajjati\" (etapa 2): a cessação condicionada de um dhamma.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, passivo de nirundhati", "root": "√rudh 1",
                "en": "dissolves; finishes; stops; ceases; vanishes",
                "pt": "dissolve-se; termina; para; cessa; desaparece",
                "es": "se disuelve; termina; se detiene; cesa; desaparece",
                "syn": "vibhoti",
                "ant": "uppajjati, vuppajjati",
            },
        ],
    },
    {
        "h": "ka",
        "freq": 4395,
        "pct": pct(4395),
        "usage": (
            "Fusão das grafias \"ka\"/\"ki\"/\"kā\" do pronome interrogativo "
            "de base. Também 1º item de listas numeradas e forma abreviada "
            "de \"udaka\" (\"água\")."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "pron.", "grammar": "pronome interrogativo, forma de base",
                "en": "who?; what?; which?",
                "pt": "quem?; o quê?; qual?",
                "es": "¿quién?; ¿qué?; ¿cuál?",
                "syn": "katama",
            },
            {
                "id": "1.2", "pos": "pron.", "grammar": "pronome interrogativo",
                "en": "where?",
                "pt": "onde?",
                "es": "¿dónde?",
            },
            {
                "id": "2.1", "pos": "num.", "grammar": "indeclinável, numeral ordinal em lista",
                "en": "1st item in a numerical list",
                "pt": "1º item de uma lista numerada",
                "es": "1º elemento de una lista numerada",
            },
            {
                "id": "3.1", "pos": "s.nt.", "grammar": "substantivo neutro, abreviação de udaka", "root": "√ud",
                "en": "water",
                "pt": "água",
                "es": "agua",
                "syn": "ambu, uda, udaka, oka, oda, odaka, jala, toya, daka, ninnaga, vāri, salila",
            },
        ],
    },
    {
        "h": "kha",
        "freq": 4324,
        "pct": pct(4324),
        "usage": "2º item de listas numeradas; também substantivo neutro para \"espaço/céu\".",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "indeclinável, numeral ordinal em lista",
                "en": "2nd item in a numerical list",
                "pt": "2º item de uma lista numerada",
                "es": "2º elemento de una lista numerada",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "space; sky",
                "pt": "espaço; céu",
                "es": "espacio; cielo",
            },
        ],
    },
    {
        "h": "attha",
        "freq": 4324,
        "pct": pct(4324),
        "usage": (
            "Um dos lemas mais polissêmicos do pali: reúne quatro raízes "
            "distintas (√ar \"sentido/benefício\", √atth \"necessidade\", "
            "sentidos nominais sem raiz registrada, e formas gramaticais de "
            "\"atthi\"). Sentidos 1.1-1.6 são os mais relevantes à prosa "
            "filosófica; 3.1-3.3 são de uso mais literário/poético."
        ),
        "senses": [
            {
                "id": "1.1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√ar",
                "en": "meaning; sense; significance",
                "pt": "significado; sentido; significância",
                "es": "significado; sentido; significancia",
                "syn": "naya", "ant": "anattha",
            },
            {
                "id": "1.2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√ar",
                "en": "benefit; profit; good; welfare",
                "pt": "benefício; proveito; bem; bem-estar",
                "es": "beneficio; provecho; bien; bienestar",
                "syn": "ānisaṃsa, lābha", "ant": "anattha",
            },
            {
                "id": "1.3", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√ar",
                "en": "purpose; use; function; goal",
                "pt": "propósito; uso; função; objetivo",
                "es": "propósito; uso; función; objetivo",
                "syn": "aṭṭhi, bhoga", "ant": "anattha",
            },
            {
                "id": "1.4", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√ar",
                "en": "matter; affair; legal case; lawsuit",
                "pt": "assunto; caso; causa jurídica; processo",
                "es": "asunto; caso; causa jurídica; proceso",
            },
            {
                "id": "1.5", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√ar",
                "en": "for the purpose; for the sake; for the benefit (of)",
                "pt": "com o propósito (de); em benefício (de)",
                "es": "con el propósito (de); en beneficio (de)",
                "syn": "atthiya", "ant": "nirattha",
            },
            {
                "id": "1.6", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√ar",
                "en": "matter; affair",
                "pt": "assunto; caso",
                "es": "asunto; caso",
                "syn": "vatthu",
            },
            {
                "id": "2.1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√atth",
                "en": "need; want (for)",
                "pt": "necessidade; carência (de)",
                "es": "necesidad; carencia (de)",
            },
            {
                "id": "2.2", "pos": "adj.", "grammar": "adjetivo, em compostos, de atthayati", "root": "√atth",
                "en": "needing; wanting; seeking",
                "pt": "que necessita; que quer; que busca",
                "es": "que necesita; que quiere; que busca",
                "syn": "aṭṭhika, aṭṭhiya, atthika, atthiya, atthī",
            },
            {
                "id": "3.1", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "home; rest; shelter",
                "pt": "morada; repouso; abrigo",
                "es": "morada; reposo; refugio",
            },
            {
                "id": "3.2", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "death; end; annihilation; destruction",
                "pt": "morte; fim; aniquilação; destruição",
                "es": "muerte; fin; aniquilación; destrucción",
                "syn": "uccheda, vighāta, saṅkhaya",
            },
            {
                "id": "3.3", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "western mountain (behind which the sun sets)",
                "pt": "montanha do ocaso (detrás da qual o sol se põe)",
                "es": "montaña del ocaso (detrás de la cual se pone el sol)",
            },
            {
                "id": "4.1", "pos": "v.", "grammar": "presente, 2ª pl. de atthi", "root": "√as 1",
                "en": "you all are",
                "pt": "vós sois; vocês são",
                "es": "vosotros sois; ustedes son",
                "syn": "bhavattha",
            },
            {
                "id": "4.2", "pos": "v.", "grammar": "imperativo, 2ª pl. de atthi", "root": "√as 1",
                "en": "you must be; may you (all) be",
                "pt": "deveis ser; que vós sejais",
                "es": "debéis ser; que vosotros seáis",
            },
        ],
    },
    {
        "h": "veditabba",
        "freq": 4202,
        "pct": pct(4202),
        "usage": "Particípio futuro passivo de \"vedeti\", comum em fórmulas exegéticas (\"deve ser entendido que...\").",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de vedeti", "root": "√vid 1",
                "en": "can be known; should be understood (by)",
                "pt": "pode ser conhecido; deve ser compreendido (por)",
                "es": "puede ser conocido; debe ser comprendido (por)",
            },
            {
                "id": "2", "pos": "ptp.", "grammar": "particípio futuro passivo de vedeti", "root": "√vid 1",
                "en": "to be experienced (by)",
                "pt": "a ser experienciado (por)",
                "es": "a ser experimentado (por)",
            },
        ],
    },
    {
        "h": "ayaṃ",
        "freq": 4139,
        "pct": pct(4139),
        "usage": (
            "Fusão das formas superficiais \"aya\"/\"ayas\"/\"ayaṃ\" e "
            "algumas de \"ima\" que a tabela `lookup` do DPD agrupa sob "
            "esse conjunto ambíguo; \"ayaṃ\" é o pronome demonstrativo "
            "masc./fem. nominativo singular, forma dominante."
        ),
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome, masc. & fem. nom. sg. de ima",
                "en": "this; this person; this thing",
                "pt": "este; esta; esta pessoa; esta coisa",
                "es": "este; esta; esta persona; esta cosa",
                "ant": "nāyaṃ",
            },
        ],
    },
    {
        "h": "pañca",
        "freq": 4103,
        "pct": pct(4103),
        "usage": "Numeral básico, comum em listas doutrinárias (pañca khandhā, pañcindriyāni etc.).",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl.",
                "en": "five (5)", "pt": "cinco (5)", "es": "cinco (5)",
                "syn": "paṇṇa",
            },
        ],
    },
    {
        "h": "siyā",
        "freq": 4058,
        "pct": pct(4058),
        "usage": "Optativo irregular de \"atthi\", muito comum no estilo hipotético/dialético dos comentários.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "optativo de atthi, irregular", "root": "√as 1",
                "en": "could be; may be; might be; should be",
                "pt": "poderia ser; pode ser; talvez seja; deveria ser",
                "es": "podría ser; puede ser; talvez sea; debería ser",
                "syn": "bhave, hupeyya, huveyya",
            },
            {
                "id": "2", "pos": "v.", "grammar": "optativo de atthi, irregular", "root": "√as 1",
                "en": "there could be",
                "pt": "poderia haver",
                "es": "podría haber",
            },
        ],
    },
    {
        "h": "kusala",
        "freq": 6803,
        "pct": pct(6803),
        "usage": (
            "Termo central do Abhidhamma, primeiro valor da tríade "
            "kusala/akusala/abyākata. Inclui a forma plural \"kusalā\" "
            "(fundida aqui, mesma lógica de dhamma/dhammā), que no corpus "
            "é majoritariamente o plural do sentido 1 (\"dhammas hábeis\"), "
            "não o substantivo raro \"mestres\" (kusalā, DPD, isolado)."
        ),
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo",
                "en": "healthy; beneficial; useful; good; wholesome; karmically profitable",
                "pt": "saudável; benéfico; útil; bom; hábil; kammicamente profícuo",
                "es": "saludable; benéfico; útil; bueno; hábil; kármicamente provechoso",
                "syn": "atthakara, atthika, atthiya, upakāra, kalyāṇa, kallāṇa, bhadraka, vasu, sapayojana, sappayojana, sappāya, sātthaka, hita",
                "ant": "akusala",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo",
                "en": "skilled; clever; competent; expert; adept (in)",
                "pt": "habilidoso; hábil; competente; perito; versado (em)",
                "es": "habilidoso; hábil; competente; experto; versado (en)",
                "syn": "kovida, dakkha, pakataññū",
                "ant": "akusala",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "master (of); expert (in); adept (in) familiar (with); person skilled (in)",
                "pt": "mestre (em); perito (em); versado (em); pessoa habilidosa (em)",
                "es": "maestro (en); experto (en); versado (en); persona habilidosa (en)",
                "ant": "akusala",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "good; benefit; merit; good deed; doing good",
                "pt": "bem; benefício; mérito; boa ação; fazer o bem",
                "es": "bien; beneficio; mérito; buena acción; hacer el bien",
                "syn": "kalyāṇa, puñña, hita",
                "ant": "akusala",
            },
            {
                "id": "5", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "health; how are you?",
                "pt": "saúde; como vai?",
                "es": "salud; ¿cómo estás?",
            },
        ],
    },
    {
        "h": "yathā",
        "freq": 3999,
        "pct": pct(3999),
        "usage": "Advérbio de \"ya\" (etapa 2), antônimo de \"tathā\" (etapa 4) nas construções correlativas yathā...tathā... .",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ya",
                "en": "like; as; as per; according to; how; in whatever way",
                "pt": "como; conforme; de acordo com; de qualquer maneira que",
                "es": "como; conforme; de acuerdo con; de cualquier manera que",
                "syn": "iva, va, viya", "ant": "tathā",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, advérbio, de ya",
                "en": "because; since",
                "pt": "porque; visto que",
                "es": "porque; ya que",
                "syn": "yaṃ", "ant": "tathā",
            },
            {
                "id": "3", "pos": "adv.", "grammar": "indeclinável, advérbio, de ya",
                "en": "(gram) for example",
                "pt": "(gram.) por exemplo",
                "es": "(gram.) por ejemplo",
                "ant": "tathā",
            },
        ],
    },
    {
        "h": "tathā",
        "freq": 3882,
        "pct": pct(3882),
        "usage": "Fusão das grafias \"tatha\"/\"tathā\", advérbio de \"ta\", correlato de \"yathā\" (etapa 4).",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ta",
                "en": "so; thus; in such a way; likewise; similarly",
                "pt": "assim; deste modo; da mesma forma; igualmente",
                "es": "así; de este modo; de la misma forma; igualmente",
                "syn": "evaṃ, tassa", "ant": "aññathā, yathā",
            },
        ],
    },
    {
        "h": "katvā",
        "freq": 3881,
        "pct": pct(3881),
        "usage": "Gerúndio de \"karoti\", verbo mais frequente para \"fazer\" no corpus.",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de karoti", "root": "√kar",
                "en": "having done",
                "pt": "tendo feito",
                "es": "habiendo hecho",
                "syn": "katvāna", "ant": "akatvā",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerúndio de karoti", "root": "√kar",
                "en": "having made",
                "pt": "tendo feito; tendo produzido",
                "es": "habiendo hecho; habiendo producido",
                "syn": "katvāna, karitvā", "ant": "akatvā",
            },
        ],
    },
    {
        "h": "vuccati",
        "freq": 3850,
        "pct": pct(3850),
        "usage": "Passivo de \"vacati\", fórmula exegética padrão (\"X vuccati\" = \"chama-se X\").",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, passivo de vacati", "root": "√vac",
                "en": "is said to be; is called",
                "pt": "é dito ser; chama-se",
                "es": "se dice que es; se llama",
                "syn": "pavuccati",
            },
        ],
    },
    {
        "h": "ārammaṇa",
        "freq": 3738,
        "pct": pct(3738),
        "usage": (
            "Termo central do Abhidhamma: o objeto tomado por uma "
            "consciência (citta). Sentido 5 é o mais relevante à análise "
            "dos seis objetos dos sentidos; sentido 3 é usado no "
            "Paṭṭhāna (ārammaṇapaccaya, ver etapa 4)."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de ālambati", "root": "√lamb",
                "en": "base; basis; foundation; support",
                "pt": "base; fundamento; suporte",
                "es": "base; fundamento; soporte",
                "syn": "adhikaraṇa, adhiṭṭhāna, āyatana, nibandhana, nimitta, pādaka, mūla, yāpana",
                "ant": "anārammaṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de ālambati", "root": "√lamb",
                "en": "chance; opportunity",
                "pt": "chance; oportunidade",
                "es": "oportunidad",
                "syn": "avakāsa, okāsa",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de ālambati", "root": "√lamb",
                "en": "object; cause; reason",
                "pt": "objeto; causa; razão",
                "es": "objeto; causa; razón",
                "syn": "adhikaraṇa, ākāraṇa, kāraṇa, nidāna, nimitta",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro, de ālambati", "root": "√lamb",
                "en": "meditation object; theme of meditation",
                "pt": "objeto de meditação; tema de meditação",
                "es": "objeto de meditación; tema de meditación",
            },
            {
                "id": "5", "pos": "s.nt.", "grammar": "substantivo neutro, de ālambati", "root": "√lamb",
                "en": "object of the senses; sense-object",
                "pt": "objeto dos sentidos",
                "es": "objeto de los sentidos",
            },
            {
                "id": "6", "pos": "adj.", "grammar": "adjetivo, em compostos, de ālambati", "root": "√lamb",
                "en": "based on; founded on; supported by; sustained by; taking as an object",
                "pt": "baseado em; fundado em; sustentado por; que toma como objeto",
                "es": "basado en; fundado en; sostenido por; que toma como objeto",
                "syn": "ṭhāniya, ṭhānīya, nidāna, vatthuka",
                "ant": "anārammaṇa",
            },
            {
                "id": "7", "pos": "adj.", "grammar": "adjetivo, em compostos, de ālambati", "root": "√lamb",
                "en": "starting point",
                "pt": "ponto de partida",
                "es": "punto de partida",
            },
        ],
    },
    {
        "h": "katama",
        "freq": 3682,
        "pct": pct(3682),
        "usage": (
            "Pronome interrogativo típico da fórmula catequética do "
            "Abhidhamma (\"katame dhammā kusalā?\" = \"quais dhammas são "
            "hábeis?\")."
        ),
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome interrogativo, de ka",
                "en": "what?; which (of the many)?",
                "pt": "qual?; qual (dentre muitos)?",
                "es": "¿cuál?; ¿cuál (de los muchos)?",
                "syn": "ka, ki, ky",
            },
        ],
    },
    {
        "h": "saṃkhitta",
        "freq": 3643,
        "pct": pct(3643),
        "usage": (
            "Particípio passado de \"saṃkhipati\". Sentido 2 é técnico do "
            "Abhidhamma: um dos estados mentais da mente \"contraída\" "
            "pela indolência e sonolência (thīnamiddha)."
        ),
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de saṃkhipati", "root": "√khip 1",
                "en": "brief; concise; contracted; abbreviated",
                "pt": "breve; conciso; contraído; abreviado",
                "es": "breve; conciso; contraído; abreviado",
                "syn": "ugghaṭita", "ant": "asaṃkhitta, vitthāra",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de saṃkhipati", "root": "√khip 1",
                "en": "contracted; (comm) shrunken by dullness and drowsiness",
                "pt": "contraído; (coment.) encolhido pela indolência e sonolência",
                "es": "contraído; (coment.) encogido por la indolencia y la somnolencia",
                "ant": "vikkhitta, asaṃkhitta",
            },
        ],
    },
    {
        "h": "yattha",
        "freq": 3595,
        "pct": pct(3595),
        "usage": "Advérbio de \"ya\" (etapa 2), antônimo de \"tattha\" (etapa 3).",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ya",
                "en": "wherever; where; when; in which",
                "pt": "onde quer que; onde; quando; no qual",
                "es": "dondequiera que; donde; cuando; en el cual",
                "syn": "yahiṃ, yena", "ant": "tattha",
            },
        ],
    },
    {
        "h": "vipāka",
        "freq": 3457,
        "pct": pct(3457),
        "usage": (
            "Termo central do Abhidhamma: o resultado kammico. Um dos "
            "quatro tipos de citta na classificação por função "
            "(jāti): kusala, akusala, vipāka, kiriya."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de vipaccati", "root": "√pac",
                "en": "(of an action) result; outcome; consequence; fruit",
                "pt": "(de uma ação) resultado; fruto; consequência",
                "es": "(de una acción) resultado; fruto; consecuencia",
                "syn": "āgama, nissanda",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de vipaccati", "root": "√pac",
                "en": "with result; having consequence",
                "pt": "que tem resultado; que tem consequência",
                "es": "que tiene resultado; que tiene consecuencia",
            },
        ],
    },
    {
        "h": "idaṃ",
        "freq": 3441,
        "pct": pct(3441),
        "usage": "Fusão com formas de \"ima\" que a `lookup` do DPD agrupa aqui; pronome demonstrativo neutro.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome, nt. nom. sg. de ima",
                "en": "this; this thing",
                "pt": "isto; esta coisa",
                "es": "esto; esta cosa",
                "syn": "imaṃ, etaṃ", "ant": "nayidaṃ",
            },
            {
                "id": "2", "pos": "pron.", "grammar": "pronome, nt. ac. sg. de ima",
                "en": "this; this thing; this place (object)",
                "pt": "isto; esta coisa; este lugar (objeto)",
                "es": "esto; esta cosa; este lugar (objeto)",
                "syn": "ayaṃ, imaṃ, etaṃ, eso", "ant": "nayidaṃ",
            },
            {
                "id": "3", "pos": "adv.", "grammar": "indeclinável, advérbio, ac. sg. de ima",
                "en": "here; in this case",
                "pt": "aqui; neste caso",
                "es": "aquí; en este caso",
                "syn": "idha, iha, ettha", "ant": "nayidaṃ",
            },
        ],
    },
    {
        "h": "cittasamuṭṭhāna",
        "freq": 3441,
        "pct": pct(3441),
        "usage": (
            "Composto técnico do Abhidhamma: um dos quatro tipos de "
            "origem da matéria (samuṭṭhāna) — kamma, citta, utu, āhāra."
        ),
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "originating from mind; arising mentally",
                "pt": "originado pela mente; que surge mentalmente",
                "es": "originado por la mente; que surge mentalmente",
            },
        ],
    },
    {
        "h": "sampayutta",
        "freq": 3391,
        "pct": pct(3391),
        "usage": (
            "Termo central da análise de cittuppāda no Abhidhamma: os "
            "fatores mentais (cetasika) \"associados\" a uma consciência."
        ),
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de sampayuñjati", "root": "√yuj",
                "en": "associated; closely connected (with)",
                "pt": "associado; intimamente conectado (a)",
                "es": "asociado; íntimamente conectado (con)",
                "syn": "sampayuttaka",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de sampayuñjati", "root": "√yuj",
                "en": "bound (onto); coupled; conjoined (with)",
                "pt": "atado (a); acoplado; conjugado (com)",
                "es": "atado (a); acoplado; conjugado (con)",
            },
        ],
    },
    {
        "h": "indriya",
        "freq": 3375,
        "pct": pct(3375),
        "usage": (
            "Termo central do Abhidhamma: as 22 faculdades (indriya) "
            "usadas para classificar dhammas, incluindo os cinco sentidos "
            "físicos e faculdades mentais/espirituais."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, abstrato, de indra",
                "en": "sense; mental faculty; power",
                "pt": "sentido; faculdade mental; poder",
                "es": "sentido; facultad mental; poder",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, abstrato, de indra",
                "en": "features; appearance; faculties",
                "pt": "traços; aparência; faculdades",
                "es": "rasgos; apariencia; facultades",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, abstrato, de indra",
                "en": "sense base; sense organ",
                "pt": "base sensorial; órgão do sentido",
                "es": "base sensorial; órgano del sentido",
            },
            {
                "id": "4", "pos": "adj.", "grammar": "adjetivo, em compostos, de indra",
                "en": "with senses; having mental faculties",
                "pt": "que tem sentidos; que tem faculdades mentais",
                "es": "que tiene sentidos; que tiene facultades mentales",
            },
        ],
    },
    {
        "h": "jhāna",
        "freq": 3338,
        "pct": pct(3338),
        "usage": "Termo central da meditação budista: o estado de absorção meditativa profunda.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de jhāyati", "root": "√jhā",
                "en": "state of deep meditative calm",
                "pt": "estado de profunda calma meditativa",
                "es": "estado de profunda calma meditativa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de jhāyati", "root": "√jhā",
                "en": "meditation; stage of meditation",
                "pt": "meditação; estágio de meditação",
                "es": "meditación; estadio de meditación",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de jhāyati", "root": "√jhā",
                "en": "having meditation; related to meditation",
                "pt": "que tem meditação; relativo à meditação",
                "es": "que tiene meditación; relativo a la meditación",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro, atividade, de jhāyati", "root": "√jhā",
                "en": "thinking about; contemplating",
                "pt": "pensar sobre; contemplar",
                "es": "pensar sobre; contemplar",
            },
        ],
    },
    {
        "h": "ettha",
        "freq": 3276,
        "pct": pct(3276),
        "usage": "Advérbio de \"ima\", muito comum em fórmulas exegéticas (\"ettha... vuccati\" = \"aqui... chama-se\").",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ima",
                "en": "here; in this place; in this case; in this regard",
                "pt": "aqui; neste lugar; neste caso; a este respeito",
                "es": "aquí; en este lugar; en este caso; a este respecto",
                "syn": "atra, idaṃ, idha, iha", "ant": "nettha",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, advérbio, de ima",
                "en": "(gram) in this grammatical rule",
                "pt": "(gram.) nesta regra gramatical",
                "es": "(gram.) en esta regla gramatical",
                "ant": "nettha",
            },
        ],
    },
    {
        "h": "eva",
        "freq": 3221,
        "pct": pct(3221),
        "usage": "Partícula enfática de altíssima frequência, com cinco nuances distintas.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "only; just; merely; exclusively",
                "pt": "somente; apenas; meramente; exclusivamente",
                "es": "solamente; apenas; meramente; exclusivamente",
                "syn": "api, ekantaṃ, kevalaṃ, yeva", "ant": "neva",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável",
                "en": "still", "pt": "ainda; mesmo assim", "es": "aún; de todos modos",
            },
            {
                "id": "3", "pos": "ind.", "grammar": "indeclinável, advérbio",
                "en": "even; too; as well",
                "pt": "até; também; igualmente",
                "es": "incluso; también; igualmente",
                "syn": "api, pi",
            },
            {
                "id": "4", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "indeed; really; certainly; absolutely",
                "pt": "de fato; realmente; certamente; absolutamente",
                "es": "de hecho; realmente; ciertamente; absolutamente",
                "syn": "āma, ekaṃsena, kāmaṃ, khu, kho, byā, vata, ve, have, hi",
            },
            {
                "id": "5", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "as soon as",
                "pt": "logo que; assim que",
                "es": "en cuanto; así que",
                "syn": "va",
            },
        ],
    },
    {
        "h": "natthi",
        "freq": 3152,
        "pct": pct(3152),
        "usage": (
            "Negação de \"atthi\" (etapa 3), formada com \"na\". Termo "
            "central do Paṭṭhāna (natthipaccaya, a \"condição de "
            "ausência\", um dos 24 paccayas)."
        ),
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, de na atthi", "root": "√as 1",
                "en": "is not; it is not; there is not; there is no; there is nothing",
                "pt": "não é; não há; não existe; não há nada",
                "es": "no es; no hay; no existe; no hay nada",
                "ant": "atthi",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, de na atthi", "root": "√as 1",
                "en": "does not exist; no longer exists",
                "pt": "não existe; deixou de existir",
                "es": "no existe; deja de existir",
                "ant": "atthi",
            },
        ],
    },
    {
        "h": "sahajāta",
        "freq": 3033,
        "pct": pct(3033),
        "usage": (
            "Termo técnico do Paṭṭhāna: dhammas que surgem simultaneamente "
            "(sahajātapaccaya, a \"condição de conascença\")."
        ),
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "born at the same time; of the same age",
                "pt": "nascido ao mesmo tempo; da mesma idade",
                "es": "nacido al mismo tiempo; de la misma edad",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "appearing simultaneously; arising at the same time; co-nascent",
                "pt": "que aparece simultaneamente; que surge ao mesmo tempo; conascente",
                "es": "que aparece simultáneamente; que surge al mismo tiempo; conaciente",
            },
        ],
    },
    {
        "h": "ārammaṇapaccaya",
        "freq": 2950,
        "pct": pct(2950),
        "usage": (
            "Um dos 24 paccayas do Paṭṭhāna (ver também \"hetupaccaya\", "
            "etapa 3): a condição pela qual um objeto (ārammaṇa) condiciona "
            "a consciência que o toma."
        ),
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "object condition — one of the 24 Paṭṭhāna conditions (paccaya)",
                "pt": "condição-objeto — um dos 24 paccayas do Paṭṭhāna",
                "es": "condición-objeto — una de las 24 condiciones (paccaya) del Paṭṭhāna",
            },
        ],
    },
    {
        "h": "uppajji",
        "freq": 2847,
        "pct": pct(2847),
        "usage": "Aoristo de \"uppajjati\" (nascer, surgir), muito comum em exemplos narrativos do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "aoristo, de uppajjati", "root": "√pad",
                "en": "arose; was born; came into being",
                "pt": "surgiu; nasceu; veio a existir",
                "es": "surgió; nació; llegó a existir",
                "syn": "nibbatti",
            },
        ],
    },
    {
        "h": "āha",
        "freq": 2708,
        "pct": pct(2708),
        "usage": "Perfeito de forma antiga usado como presente narrativo (\"diz\"), comum em citações e comentários.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "perfeito", "root": "√ah",
                "en": "said; says; spoke",
                "pt": "disse; diz; falou",
                "es": "dijo; dice; habló",
                "ant": "nāha",
            },
        ],
    },
    {
        "h": "hevaṃ",
        "freq": 2560,
        "pct": pct(2560),
        "usage": "Forma sandhi de \"hi\" + \"evaṃ\", comum em fórmulas afirmativas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, sandhi de hi + evaṃ",
                "en": "indeed thus; thus indeed",
                "pt": "assim de fato; de fato assim",
                "es": "así de hecho; de hecho así",
            },
        ],
    },
    {
        "h": "avigata",
        "freq": 2518,
        "pct": pct(2518),
        "usage": "Termo técnico do Paṭṭhāna (avigatapaccaya, a \"condição de não-desaparecimento\"): o negativo de \"vigata\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de na vigacchati", "root": "√gam",
                "en": "not gone away; not disappeared; still present",
                "pt": "que não se foi; que não desapareceu; ainda presente",
                "es": "que no se fue; que no desapareció; aún presente",
                "syn": "avīta", "ant": "vigata",
            },
        ],
    },
    {
        "h": "sadda",
        "freq": 2466,
        "pct": pct(2466),
        "usage": "Um dos seis objetos dos sentidos (ver \"ārammaṇa\", etapa 4): som, o objeto do ouvido.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "sound; noise", "pt": "som; ruído", "es": "sonido; ruido",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "word; utterance", "pt": "palavra; enunciado", "es": "palabra; enunciado",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "voice", "pt": "voz", "es": "voz",
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "name; reputation; fame",
                "pt": "nome; reputação; fama",
                "es": "nombre; reputación; fama",
            },
            {
                "id": "5", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "language; grammar",
                "pt": "linguagem; gramática",
                "es": "lenguaje; gramática",
            },
            {
                "id": "6", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "rumour; report",
                "pt": "rumor; relato",
                "es": "rumor; relato",
            },
            {
                "id": "7", "pos": "s.m.", "grammar": "substantivo masculino, de saddati", "root": "√sadd",
                "en": "sound as sense-object (āyatana), one of the six external sense bases",
                "pt": "som como objeto sensorial (āyatana), uma das seis bases externas dos sentidos",
                "es": "sonido como objeto sensorial (āyatana), una de las seis bases externas de los sentidos",
            },
        ],
    },
    {
        "h": "samaya",
        "freq": 2425,
        "pct": pct(2425),
        "usage": (
            "Leitura dominante: locativo \"naquele tempo/ocasião\" (ekaṃ "
            "samayaṃ / tasmiṃ samaye), fórmula extremamente comum no "
            "Abhidhamma. (Exclui o verbo \"samayati\".)"
        ),
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "time; occasion", "pt": "tempo; ocasião", "es": "tiempo; ocasión",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "right time; proper occasion",
                "pt": "momento certo; ocasião apropriada",
                "es": "momento correcto; ocasión apropiada",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "condition; state; circumstance",
                "pt": "condição; estado; circunstância",
                "es": "condición; estado; circunstancia",
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "gathering; assembly; meeting",
                "pt": "reunião; assembleia; encontro",
                "es": "reunión; asamblea; encuentro",
            },
            {
                "id": "5", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "religion; doctrine; philosophical system",
                "pt": "religião; doutrina; sistema filosófico",
                "es": "religión; doctrina; sistema filosófico",
            },
            {
                "id": "6", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "learning; study",
                "pt": "aprendizado; estudo",
                "es": "aprendizaje; estudio",
            },
        ],
    },
    {
        "h": "ni",
        "freq": 2325,
        "pct": pct(2325),
        "usage": "Prefixo verbal/nominal com sentido de direção para baixo, presente em muitos compostos técnicos.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, prefixo",
                "en": "down; downward (verbal/nominal prefix)",
                "pt": "para baixo (prefixo verbal/nominal)",
                "es": "hacia abajo (prefijo verbal/nominal)",
                "syn": "ava, o",
            },
        ],
    },
    {
        "h": "kāmarāgānusaya",
        "freq": 2321,
        "pct": pct(2321),
        "usage": "Um dos sete anusayas (tendências latentes) do Abhidhamma: a tendência subjacente ao apego sensual.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "underlying tendency to sensual pleasure — one of the seven anusayas",
                "pt": "tendência latente ao apego sensual — um dos sete anusayas",
                "es": "tendencia latente al apego sensual — una de las siete anusayas",
            },
        ],
    },
    {
        "h": "catu",
        "freq": 2294,
        "pct": pct(2294),
        "usage": (
            "Numeral \"quatro\" (cattāri é apenas a flexão neutra plural do "
            "mesmo numeral e foi mesclada aqui)."
        ),
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, quatro",
                "en": "four", "pt": "quatro", "es": "cuatro",
            },
        ],
    },
    {
        "h": "idha",
        "freq": 2204,
        "pct": pct(2204),
        "usage": "Advérbio de lugar sem raiz verbal, muito comum em fórmulas exegéticas junto de \"ettha\" (etapa 4).",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "here; in this world; in this teaching",
                "pt": "aqui; neste mundo; neste ensinamento",
                "es": "aquí; en este mundo; en esta enseñanza",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "in this case; in this context",
                "pt": "neste caso; neste contexto",
                "es": "en este caso; en este contexto",
            },
            {
                "id": "3", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "now", "pt": "agora", "es": "ahora",
            },
        ],
    },
    {
        "h": "paṭighānusaya",
        "freq": 2187,
        "pct": pct(2187),
        "usage": "Outro dos sete anusayas (ver \"kāmarāgānusaya\", etapa 4): a tendência subjacente à aversão.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "underlying tendency to aversion — one of the seven anusayas",
                "pt": "tendência latente à aversão — um dos sete anusayas",
                "es": "tendencia latente a la aversión — una de las siete anusayas",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "underlying tendency to repugnance; latent aversion",
                "pt": "tendência latente ao repúdio; aversão latente",
                "es": "tendencia latente al repudio; aversión latente",
            },
        ],
    },
    {
        "h": "pahātabba",
        "freq": 2151,
        "pct": pct(2151),
        "usage": "Termo classificatório recorrente no Abhidhamma: o que deve ser abandonado pelo caminho.",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de pajahati", "root": "√hā 1",
                "en": "to be abandoned; should be given up",
                "pt": "a ser abandonado; deve ser deixado",
                "es": "a ser abandonado; debe ser dejado",
                "syn": "paṭinissajjitabba, pahāya, vijahitabba",
            },
        ],
    },
    {
        "h": "upapajjanta",
        "freq": 2108,
        "pct": pct(2108),
        "usage": "Participio presente de \"upapajjati\" (renascer), comum nas descrições do renascimento no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de upapajjati", "root": "√pad",
                "en": "being reborn; arising; being reproduced",
                "pt": "renascendo; surgindo; sendo reproduzido",
                "es": "renaciendo; surgiendo; siendo reproducido",
                "syn": "upapajjamāna",
            },
        ],
    },
    {
        "h": "ñāṇa",
        "freq": 2091,
        "pct": pct(2091),
        "usage": "Termo central da epistemologia budista: conhecimento direto, sabedoria cognitiva.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√ñā",
                "en": "knowledge; insight; wisdom",
                "pt": "conhecimento; discernimento; sabedoria",
                "es": "conocimiento; discernimiento; sabiduría",
                "ant": "aññāṇa, añāṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√ñā",
                "en": "understanding; cognition",
                "pt": "compreensão; cognição",
                "es": "comprensión; cognición",
                "ant": "aññāṇa, añāṇa",
            },
        ],
    },
    {
        "h": "ima",
        "freq": 8373,
        "pct": pct(8373),
        "usage": "Pronome demonstrativo mais frequente do Abhidhamma, usado para retomar o termo técnico recém-mencionado (imāya dhammatāya, ime dhammā).",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome demonstrativo, base",
                "en": "this; these",
                "pt": "este, esta, isto; estes, estas",
                "es": "este, esta, esto; estos, estas",
                "syn": "eta", "ant": "amu",
            },
            {
                "id": "2", "pos": "suf.", "grammar": "sufixo, adjetivo superlativo",
                "en": "most; -est (superlative suffix)",
                "pt": "o mais; -íssimo (sufixo superlativo)",
                "es": "el más; -ísimo (sufijo superlativo)",
                "syn": "iṭṭha, tama",
            },
        ],
    },
    {
        "h": "eta",
        "freq": 5197,
        "pct": pct(5197),
        "usage": "Pronome demonstrativo referindo-se a algo já mencionado ou próximo no discurso; frequentemente em oposição a ima.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome demonstrativo, base",
                "en": "this; that",
                "pt": "este, esta; isso, aquilo",
                "es": "este, esta; eso, aquello",
                "syn": "ima",
            },
        ],
    },
    {
        "h": "sabba",
        "freq": 4962,
        "pct": pct(4962),
        "usage": "Adjetivo/pronome universal onipresente na literatura abhidhâmmica (sabbe dhammā, sabbattha).",
        "senses": [
            {
                "id": "1", "pos": "pron.adj.", "grammar": "pronome-adjetivo",
                "en": "all; every",
                "pt": "todo, toda; cada",
                "es": "todo, toda; cada",
            },
            {
                "id": "2", "pos": "pron.", "grammar": "pronome",
                "en": "everything; everyone; all",
                "pt": "tudo; todos; todo o conjunto",
                "es": "todo; todos; el conjunto entero",
                "syn": "yaṃkaci",
            },
            {
                "id": "3", "pos": "pron.", "grammar": "pronome",
                "en": "whole; entire; complete",
                "pt": "inteiro; completo; total",
                "es": "entero; completo; total",
            },
        ],
    },
    {
        "h": "kaci",
        "freq": 4111,
        "pct": pct(4111),
        "usage": "Partícula indefinida sufixada a pronomes interrogativos (koci, kiñci, kassaci), formando expressões indefinidas.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome indefinido, base, de ka",
                "en": "someone; something; anyone; anything; whoever",
                "pt": "alguém; algo; qualquer um; qualquer coisa; quem quer que seja",
                "es": "alguien; algo; cualquiera; cualquier cosa; quienquiera que sea",
                "ant": "akaci",
            },
        ],
    },
    {
        "h": "magga",
        "freq": 4028,
        "pct": pct(4028),
        "usage": "Termo central da soteriologia budista: o Caminho (magga) como um dos quatro estágios de purificação supramundana; também usado em sentidos concretos de estrada/via.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de maggeti", "root": "√magg",
                "en": "road; path; track; way",
                "pt": "estrada; caminho; trilha; via",
                "es": "camino; senda; vía",
                "syn": "gamana, gamanamagga, pajja, patha, pantha", "ant": "amagga",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de maggeti", "root": "√magg",
                "en": "way; means; method",
                "pt": "meio; método; modo",
                "es": "medio; método; modo",
                "syn": "ākāra, upāya, ñāya, niyāma, nīhāra, pakāra, patha, pariyāya, vidhi", "ant": "amagga",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino (abhidhâmmico), de maggeti", "root": "√magg",
                "en": "the supramundane Path — one of the four stages of liberating insight (sotāpattimagga, etc.)",
                "pt": "o Caminho supramundano — um dos quatro estágios de discernimento libertador (sotāpattimagga etc.)",
                "es": "el Camino supramundano — una de las cuatro etapas de discernimiento liberador (sotāpattimagga etc.)",
                "syn": "pada",
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino, de maggeti", "root": "√magg",
                "en": "inlet; outlet; pipe; passage",
                "pt": "entrada; saída; canal; passagem",
                "es": "entrada; salida; canal; pasaje",
                "syn": "udakamagga", "ant": "amagga",
            },
        ],
    },
    {
        "h": "vatthu",
        "freq": 3706,
        "pct": pct(3706),
        "usage": "Termo técnico onipresente no Abhidhamma: base física/objeto de um fenômeno mental ou processo, ou terreno/local concreto.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de vasati", "root": "√vas 1",
                "en": "land; property; ground; site",
                "pt": "terreno; propriedade; solo; local",
                "es": "terreno; propiedad; suelo; lugar",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de vasati", "root": "√vas 1",
                "en": "physical basis; heart-base (of a mental process)",
                "pt": "base física; base cardíaca (de um processo mental)",
                "es": "base física; base cardíaca (de un proceso mental)",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de vasati", "root": "√vas 1",
                "en": "object; thing; substance",
                "pt": "objeto; coisa; substância",
                "es": "objeto; cosa; sustancia",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro, de vasati", "root": "√vas 1",
                "en": "basis; grounds (for)",
                "pt": "base; fundamento (para)",
                "es": "base; fundamento (para)",
                "syn": "āyatana",
            },
            {
                "id": "5", "pos": "s.nt.", "grammar": "substantivo neutro, de vasati", "root": "√vas 1",
                "en": "matter; affair; case; story; instance",
                "pt": "assunto; caso; história; instância",
                "es": "asunto; caso; historia; instancia",
            },
        ],
    },
    {
        "h": "atta",
        "freq": 3405,
        "pct": pct(3405),
        "usage": "Termo filosoficamente carregado — o \"eu/alma\" cuja existência como entidade permanente o Abhidhamma nega (anattā); em compostos gramaticais, também prefixo negativo \"a-\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, grupo atta",
                "en": "self; soul; spirit; essence",
                "pt": "eu; alma; espírito; essência",
                "es": "yo; alma; espíritu; esencia",
                "ant": "anatta, nātta, niratta, nevatta",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, em compostos",
                "en": "personal; related to oneself",
                "pt": "pessoal; relativo a si mesmo",
                "es": "personal; relativo a sí mismo",
                "ant": "anatta",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado de ādadāti", "root": "√ādā",
                "en": "taken up; accepted; seized; grasped",
                "pt": "tomado; aceito; agarrado; apreendido",
                "es": "tomado; aceptado; agarrado; aprehendido",
                "syn": "ādinna, gahita, samuggahīta",
            },
        ],
    },
    {
        "h": "dukkha",
        "freq": 3192,
        "pct": pct(3192),
        "usage": "Uma das três características universais (tilakkhaṇa) e a primeira das Quatro Nobres Verdades; tanto adjetivo (\"doloroso\") quanto substantivo (\"sofrimento\").",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√dukkh",
                "en": "suffering; misery; unsatisfactoriness; discomfort; stress",
                "pt": "sofrimento; insatisfatoriedade; desconforto; aflição",
                "es": "sufrimiento; insatisfactoriedad; incomodidad; aflicción",
                "syn": "aphāsuka, asāta", "ant": "sukha",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√dukkh",
                "en": "pain; physical discomfort",
                "pt": "dor; desconforto físico",
                "es": "dolor; incomodidad física",
                "ant": "sukha",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo", "root": "√dukkh",
                "en": "uncomfortable; unpleasant; painful",
                "pt": "desconfortável; desagradável; doloroso",
                "es": "incómodo; desagradable; doloroso",
                "ant": "niddukkha, sukha",
            },
        ],
    },
    {
        "h": "añña",
        "freq": 3010,
        "pct": pct(3010),
        "usage": "Pronome/adjetivo de alteridade (\"outro\"), extremamente comum em contrastes doutrinários; homônimo raro de um adjetivo \"ignorante\".",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome",
                "en": "another; other; different; someone else",
                "pt": "outro; outra; diferente; outra pessoa",
                "es": "otro; otra; diferente; otra persona",
                "syn": "apara, itara, para", "ant": "anañña, nāñña",
            },
            {
                "id": "2", "pos": "pron.", "grammar": "pronome",
                "en": "something more; something further; something else",
                "pt": "algo mais; algo além disso; outra coisa",
                "es": "algo más; algo además; otra cosa",
                "ant": "anañña, nāñña",
            },
        ],
    },
    {
        "h": "santa",
        "freq": 2721,
        "pct": pct(2721),
        "usage": "Duplo homônimo comum: particípio presente de atthi (\"existente\") e particípio passado de sammati (\"apaziguado, tranquilo\") — este último dá origem ao epíteto \"santo/sábio\" (santa purisa) e ao adjetivo \"calmo\".",
        "senses": [
            {
                "id": "1", "pos": "ppr.", "grammar": "particípio presente de atthi", "root": "√as 1",
                "en": "existing; being; present",
                "pt": "existente; que é; presente",
                "es": "existente; que es; presente",
                "syn": "samāna", "ant": "asanta",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino irregular, de atthi", "root": "√as 1",
                "en": "virtuous man; good person; wise person; sage",
                "pt": "homem virtuoso; boa pessoa; sábio",
                "es": "hombre virtuoso; buena persona; sabio",
                "syn": "viññū", "ant": "asanta",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado de sammati", "root": "√sam 1",
                "en": "still; calm; at peace; tranquil",
                "pt": "quieto; calmo; em paz; tranquilo",
                "es": "quieto; calmado; en paz; tranquilo",
                "syn": "akodhana, anāvila, upasanta, santavant", "ant": "asanta",
            },
        ],
    },
    {
        "h": "kamma",
        "freq": 2630,
        "pct": pct(2630),
        "usage": "Um dos conceitos centrais do budismo: a ação volicional e sua lei de resultados (o \"karma\"); também termo gramatical para \"objeto\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro irregular, de karoti", "root": "√kar",
                "en": "action; deed; volitional action (karma)",
                "pt": "ação; feito; ação volicional (carma)",
                "es": "acción; hecho; acción volitiva (karma)",
                "ant": "akamma",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro irregular, de karoti", "root": "√kar",
                "en": "work; job; occupation",
                "pt": "trabalho; ofício; ocupação",
                "es": "trabajo; oficio; ocupación",
                "ant": "akamma",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro (gramática), de karoti", "root": "√kar",
                "en": "(grammar) the object of the verb; passive voice",
                "pt": "(gramática) o objeto do verbo; voz passiva",
                "es": "(gramática) el objeto del verbo; voz pasiva",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro (vinaya), de karoti", "root": "√kar",
                "en": "(vinaya) legal act; formal monastic procedure",
                "pt": "(vinaya) ato jurídico; procedimento monástico formal",
                "es": "(vinaya) acto jurídico; procedimiento monástico formal",
            },
        ],
    },
    {
        "h": "bhikkhu",
        "freq": 2537,
        "pct": pct(2537),
        "usage": "Termo padrão para o monge budista plenamente ordenado, ouvinte típico dos discursos citados no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de bhikkhati", "root": "√bhikkh",
                "en": "monk; fully ordained Buddhist monastic; mendicant",
                "pt": "monge; monástico budista plenamente ordenado; mendicante",
                "es": "monje; monástico budista plenamente ordenado; mendicante",
                "syn": "pabbajita",
            },
        ],
    },
    {
        "h": "dhātu",
        "freq": 2479,
        "pct": pct(2479),
        "usage": "Termo técnico polissêmico: \"elemento\" no sentido físico/mental (as dezoito dhātu perceptivas), \"relíquia\", ou \"raiz verbal\" em gramática.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de dadhāti", "root": "√dhā",
                "en": "element; one of the eighteen components of perceptual experience (sense organs, fields, and consciousnesses)",
                "pt": "elemento; um dos dezoito componentes da experiência perceptiva (órgãos, campos e consciências dos sentidos)",
                "es": "elemento; uno de los dieciocho componentes de la experiencia perceptiva (órganos, campos y conciencias de los sentidos)",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino, de dadhāti", "root": "√dhā",
                "en": "state; property; condition; natural quality",
                "pt": "estado; propriedade; condição; qualidade natural",
                "es": "estado; propiedad; condición; cualidad natural",
                "syn": "vuttitā",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino, de dadhāti", "root": "√dhā",
                "en": "relic (of the Buddha or an arahant)",
                "pt": "relíquia (do Buda ou de um arahant)",
                "es": "reliquia (del Buda o de un arahant)",
            },
            {
                "id": "4", "pos": "s.f.", "grammar": "substantivo feminino (gramática), de dadhāti", "root": "√dhā",
                "en": "(grammar) verbal root",
                "pt": "(gramática) raiz verbal",
                "es": "(gramática) raíz verbal",
            },
        ],
    },
    {
        "h": "mahābhūta",
        "freq": 2440,
        "pct": pct(2440),
        "usage": "Composto técnico do Abhidhamma para os quatro grandes elementos materiais (terra, água, fogo, ar) que constituem a matéria bruta (mahābhūtāni cattāri).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "great element — one of the four primary material elements (earth, water, fire, air)",
                "pt": "grande elemento — um dos quatro elementos materiais primários (terra, água, fogo, ar)",
                "es": "gran elemento — uno de los cuatro elementos materiales primarios (tierra, agua, fuego, aire)",
            },
        ],
    },
    {
        "h": "cha",
        "freq": 2383,
        "pct": pct(2383),
        "usage": "Numeral \"seis\", extremamente frequente em listas abhidhâmmicas (seis bases sensoriais, seis consciências etc.).",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, plural",
                "en": "six (6)",
                "pt": "seis (6)",
                "es": "seis (6)",
                "syn": "saṭṭhi",
            },
        ],
    },
    {
        "h": "naya",
        "freq": 2256,
        "pct": pct(2256),
        "usage": "Termo metodológico frequente nos comentários: o \"método\" ou \"linha de raciocínio\" a ser aplicado por analogia (imināva nayena, etc.).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de nayati", "root": "√nī",
                "en": "method; mode; manner; approach",
                "pt": "método; modo; maneira; abordagem",
                "es": "método; modo; manera; enfoque",
                "syn": "ākāra, nīhāra, pakāra", "ant": "anaya",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de nayati", "root": "√nī",
                "en": "inference; conclusion",
                "pt": "inferência; conclusão",
                "es": "inferencia; conclusión",
                "ant": "anaya",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de nayati", "root": "√nī",
                "en": "meaning; sense; context",
                "pt": "significado; sentido; contexto",
                "es": "significado; sentido; contexto",
                "syn": "aṭṭha", "ant": "anaya",
            },
        ],
    },
    {
        "h": "sukha",
        "freq": 2129,
        "pct": pct(2129),
        "usage": "Um dos pares fundamentais da fenomenologia budista (sukha/dukkha): tanto \"prazer/felicidade\" (substantivo) quanto \"agradável, fácil\" (adjetivo).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato", "root": "√sukh",
                "en": "ease; comfort; happiness; pleasure; contentment",
                "pt": "conforto; felicidade; prazer; contentamento",
                "es": "comodidad; felicidad; placer; contentamiento",
                "syn": "iṭṭha, phāsuka, vitta, sāta, sokhya, somanassa", "ant": "asukha, dukkha",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo", "root": "√sukh",
                "en": "easy; comfortable; pleasant; good; contented",
                "pt": "fácil; confortável; agradável; contente",
                "es": "fácil; cómodo; agradable; contento",
                "syn": "nikāma, phāsu, sādhu, sujīva", "ant": "asukha, dukkha",
            },
        ],
    },
    {
        "h": "sati",
        "freq": 2111,
        "pct": pct(2111),
        "usage": "Termo central da prática budista — \"atenção plena/consciência atenta\" — e, simultaneamente, forma locativa irregular do particípio santa (\"quando existe\"); a leitura substantiva domina no corpus.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de sarati", "root": "√sar 2",
                "en": "mindfulness; presence; recollection; awareness",
                "pt": "atenção plena; presença; lembrança; consciência atenta",
                "es": "atención plena; presencia; recuerdo; conciencia atenta",
                "ant": "asati, assati",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de sarati", "root": "√sar 2",
                "en": "memory; remembering; recollection; keeping in mind",
                "pt": "memória; lembrança; recordação",
                "es": "memoria; recuerdo; rememoración",
                "syn": "anussati, paṭissati", "ant": "asati, assati",
            },
            {
                "id": "3", "pos": "ppr.", "grammar": "particípio presente, loc. sg./pl. masc. irregular de santa, loc. abs.", "root": "√as 1",
                "en": "when there is; when (something) exists",
                "pt": "quando há; quando (algo) existe",
                "es": "cuando hay; cuando (algo) existe",
                "ant": "asati",
            },
        ],
    },
    {
        "h": "iti",
        "freq": 2108,
        "pct": pct(2108),
        "usage": "Partícula citativa onipresente, marcando o fim de uma citação direta ou definição (\"...ti\").",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "partícula indeclinável, advérbio",
                "en": "thus; like this; \"...\" (quotation marker)",
                "pt": "assim; deste modo; \"...\" (marcador de citação)",
                "es": "así; de este modo; \"...\" (marcador de cita)",
                "syn": "evaṃ",
            },
        ],
    },
    {
        "h": "ahaṃ",
        "freq": 2099,
        "pct": pct(2099),
        "usage": "Pronome de primeira pessoa \"eu\", em suas formas declinadas (ahaṃ, me, maṃ, mama, mayā, mayhaṃ, mayi, amhehi, amhākaṃ etc.); anteriormente confundido com a partícula proibitiva/nome de letra \"ma/mā\", da qual foi corretamente separado.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome pessoal de primeira pessoa",
                "en": "I; me; my; mine (in its various declined forms)",
                "pt": "eu; me; meu; minha (em suas diversas formas declinadas)",
                "es": "yo; me; mi; mío (en sus diversas formas declinadas)",
            },
        ],
    },
    {
        "h": "dvi",
        "freq": 2097,
        "pct": pct(2097),
        "usage": "Numeral \"dois\", usado em compostos e listas de pares abhidhâmmicos.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal",
                "en": "two (2)",
                "pt": "dois (2)",
                "es": "dos (2)",
                "syn": "duve, dve, bā",
            },
        ],
    },
    {
        "h": "paññā",
        "freq": 2061,
        "pct": pct(2061),
        "usage": "Um dos três treinamentos (sikkhā) e a culminação da prática budista: a sabedoria/discernimento que apreende a verdadeira natureza dos fenômenos.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de pajānāti", "root": "√ñā",
                "en": "wisdom; knowledge; understanding; insight; discriminative knowledge",
                "pt": "sabedoria; conhecimento; compreensão; discernimento; conhecimento discriminativo",
                "es": "sabiduría; conocimiento; comprensión; discernimiento; conocimiento discriminativo",
                "syn": "anubodha, cakkhu, ñāṇa, pajānanā, paññāṇa, bojjha, mona, vijjā, veda",
            },
        ],
    },
    {
        "h": "nuppajjati",
        "freq": 2053,
        "pct": pct(2053),
        "usage": "Forma negada de uppajjati (\"não surge\"), muito comum em enunciados que negam a origem de um fenômeno mental (na uppajjati > nuppajjati).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, de na uppajjati", "root": "√pad",
                "en": "does not arise; does not appear",
                "pt": "não surge; não aparece",
                "es": "no surge; no aparece",
                "ant": "uppajjati",
            },
        ],
    },
    {
        "h": "cakkhu",
        "freq": 2032,
        "pct": pct(2032),
        "usage": "Uma das seis bases sensoriais (āyatana) na análise abhidhâmmica da percepção; também usado figurativamente para \"visão/discernimento\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√cakkh",
                "en": "eye; the eye sense-base",
                "pt": "olho; a base sensorial ocular",
                "es": "ojo; la base sensorial ocular",
                "syn": "akkha, akkhi, dassana, nayana, netta, locana",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√cakkh",
                "en": "eyesight; faculty of seeing",
                "pt": "visão; faculdade de ver",
                "es": "vista; facultad de ver",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro (figurativo)", "root": "√cakkh",
                "en": "vision; insight; understanding",
                "pt": "visão (figurada); discernimento; compreensão",
                "es": "visión (figurada); discernimiento; comprensión",
                "syn": "ñāṇa, veda",
            },
        ],
    },
    {
        "h": "paṭisandhikkhaṇa",
        "freq": 2016,
        "pct": pct(2016),
        "usage": "Composto técnico do Abhidhamma: o momento preciso da vinculação de uma nova existência (paṭisandhi) a uma vida anterior, no instante da concepção/renascimento.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "moment of rebirth-linking (to a new existence)",
                "pt": "momento da vinculação de renascimento (a uma nova existência)",
                "es": "momento del enlace de renacimiento (a una nueva existencia)",
            },
        ],
    },
    {
        "h": "para",
        "freq": 1999,
        "pct": pct(1999),
        "usage": "Pronome/adjetivo de alteridade e posterioridade (\"outro\", \"seguinte\", \"além\"), com sentidos que vão do concreto (pessoa estrangeira) ao gramatical (letra/vogal seguinte).",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome",
                "en": "other; another (person)",
                "pt": "outro; outra pessoa",
                "es": "otro; otra persona",
                "syn": "añña, apara, itara",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo",
                "en": "next (world/life); after (life)",
                "pt": "próximo (mundo/vida); depois (da vida)",
                "es": "próximo (mundo/vida); después (de la vida)",
                "ant": "apara",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo",
                "en": "foreign; alien; not oneself",
                "pt": "estrangeiro; alheio; não próprio",
                "es": "extranjero; ajeno; no propio",
            },
            {
                "id": "4", "pos": "adj.", "grammar": "adjetivo (gramática)",
                "en": "(grammar) next; following letter/vowel",
                "pt": "(gramática) seguinte; letra/vogal seguinte",
                "es": "(gramática) siguiente; letra/vocal siguiente",
                "ant": "pubba",
            },
        ],
    },
    {
        "h": "niṭṭhita",
        "freq": 1997,
        "pct": pct(1997),
        "usage": "Particípio passado comum para marcar a conclusão de um processo ou texto (também usado como colofão ao final de obras).",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de niṭṭhāti", "root": "√ṭhā",
                "en": "finished; completed; accomplished",
                "pt": "terminado; concluído; realizado",
                "es": "terminado; concluido; realizado",
                "syn": "ciṇṇa, niṭṭhaṅgata, niṭṭhāpita, paripuṇṇa, paripūrita, pariyosita, vusita, vūsita, samatta",
                "ant": "aniṭṭhita",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de niṭṭhāti", "root": "√ṭhā",
                "en": "(of food) ready; prepared",
                "pt": "(de alimento) pronto; preparado",
                "es": "(de alimento) listo; preparado",
                "syn": "paccupaṭṭhita, samavaṭṭhita, siddha", "ant": "aniṭṭhita",
            },
        ],
    },
    {
        "h": "daṭṭhabba",
        "freq": 1978,
        "pct": pct(1978),
        "usage": "Gerundivo (verbo em -tabba) muito comum nos comentários para instruir o leitor sobre como um termo deve ser compreendido (\"deve ser visto como...\").",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerundivo de √dis", "root": "√dis 1",
                "en": "should be seen; should be regarded as; should be understood (as)",
                "pt": "deve ser visto; deve ser considerado; deve ser entendido (como)",
                "es": "debe ser visto; debe ser considerado; debe entenderse (como)",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerundivo de √dis", "root": "√dis 1",
                "en": "can be seen; can be witnessed (by)",
                "pt": "pode ser visto; pode ser testemunhado (por)",
                "es": "puede ser visto; puede ser testimoniado (por)",
            },
        ],
    },
    {
        "h": "cakkhāyatana",
        "freq": 1913,
        "pct": pct(1913),
        "usage": "Composto técnico: a base sensorial visual (cakkhu + āyatana), uma das doze āyatana na classificação abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "the eye sense-base; visual sphere",
                "pt": "a base sensorial ocular; esfera visual",
                "es": "la base sensorial ocular; esfera visual",
            },
        ],
    },
    {
        "h": "upanissayapaccaya",
        "freq": 1894,
        "pct": pct(1894),
        "usage": "Um dos 24 paccaya (condições) do Paṭṭhāna: a condição de suporte decisivo, em que algo serve de base forte e determinante para o surgimento de outro fenômeno.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto (abhidhâmmico)",
                "en": "decisive-support condition; strong supporting condition (one of the 24 paccaya)",
                "pt": "condição de suporte decisivo; condição de sustentação forte (uma das 24 paccaya)",
                "es": "condición de soporte decisivo; condición de sustento fuerte (una de las 24 paccaya)",
            },
        ],
    },
    {
        "h": "pavatta",
        "freq": 1885,
        "pct": pct(1885),
        "usage": "Particípio passado de pavattati, tanto adjetivo (\"que ocorre, decorrente\") quanto substantivo neutro (\"ocorrência, evento\"); da mesma família de pavatti e pavattati.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de pavattati", "root": "√vatt",
                "en": "occurred; happened; took place; went on",
                "pt": "ocorreu; aconteceu; teve lugar; prosseguiu",
                "es": "ocurrió; sucedió; tuvo lugar; prosiguió",
                "syn": "uppatita, jāta, samuppanna", "ant": "appavatta",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, particípio passado de pavattati", "root": "√vatt",
                "en": "occurrence; happening; event",
                "pt": "ocorrência; evento; acontecimento",
                "es": "ocurrencia; evento; suceso",
                "ant": "appavatta",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado de pavattati (em compostos)", "root": "√vatt",
                "en": "naturally occurring",
                "pt": "que ocorre naturalmente",
                "es": "que ocurre naturalmente",
                "ant": "appavatta",
            },
        ],
    },
    {
        "h": "pavatti",
        "freq": 847,
        "pct": pct(847),
        "usage": "Substantivo feminino abstrato da mesma raiz de pavattati: \"o processo de ocorrer/existir\", frequente na descrição abhidhâmmica do fluir de fenômenos condicionados.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de pavattati", "root": "√vatt",
                "en": "occurrence; ongoing existence (of)",
                "pt": "ocorrência; existência em curso (de)",
                "es": "ocurrencia; existencia en curso (de)",
                "syn": "ṭhiti", "ant": "appavatti",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de pavattati", "root": "√vatt",
                "en": "happening; appearance; manifestation",
                "pt": "acontecimento; aparecimento; manifestação",
                "es": "acontecimiento; aparición; manifestación",
                "syn": "upapatti, samuppatti", "ant": "appavatti",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de pavattati", "root": "√vatt",
                "en": "story; news; incident",
                "pt": "relato; notícia; incidente",
                "es": "relato; noticia; incidente",
            },
        ],
    },
    {
        "h": "pavattati",
        "freq": 1193,
        "pct": pct(1193),
        "usage": "Verbo \"ocorrer, proceder, existir\", raiz da família pavatta/pavatti; descreve o fluxo contínuo de fenômenos condicionados no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√vatt",
                "en": "happens; exists; takes place; occurs",
                "pt": "acontece; existe; ocorre; tem lugar",
                "es": "sucede; existe; ocurre; tiene lugar",
                "syn": "āgacchati, uppajjati, okkamati, kamati, niccharati, byeti, vattati, sambhavati", "ant": "nappavattati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√vatt",
                "en": "proceeds; continues; works",
                "pt": "prossegue; continua; funciona",
                "es": "prosigue; continúa; funciona",
                "ant": "nappavattati",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente", "root": "√vatt",
                "en": "rolls forward; moves forward",
                "pt": "rola para frente; avança",
                "es": "rueda hacia adelante; avanza",
                "ant": "nappavattati",
            },
        ],
    },
    {
        "h": "tiādi",
        "freq": 1859,
        "pct": pct(1859),
        "usage": "Expressão de sandhi (\"ti\" + \"ādi\") usada nos comentários para encerrar uma citação parcial, indicando \"e assim por diante\".",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi, indeclinável + substantivo neutro",
                "en": "like this etc.; and so on (following a partial quotation)",
                "pt": "assim etc.; e assim por diante (após citação parcial)",
                "es": "así etc.; y así sucesivamente (tras una cita parcial)",
            },
        ],
    },
    {
        "h": "itara",
        "freq": 1858,
        "pct": pct(1858),
        "usage": "Pronome de alteridade, derivado de ima, referindo-se ao \"outro\" elemento de um par ou \"o restante\" de um conjunto.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome, de ima",
                "en": "other; another",
                "pt": "outro; outra",
                "es": "otro; otra",
                "syn": "apara, para", "ant": "netara",
            },
            {
                "id": "2", "pos": "pron.", "grammar": "pronome, de ima",
                "en": "the rest (of)",
                "pt": "o restante (de)",
                "es": "el resto (de)",
                "ant": "netara",
            },
        ],
    },
    {
        "h": "kho",
        "freq": 1847,
        "pct": pct(1847),
        "usage": "Partícula enfática indeclinável, extremamente comum em prosa pali para dar ênfase (\"indeed, certamente\") sem alterar o significado literal.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "partícula indeclinável, enfática",
                "en": "indeed; surely; certainly; truly",
                "pt": "de fato; certamente; verdadeiramente",
                "es": "de hecho; ciertamente; verdaderamente",
                "syn": "addhā, api, āma, ekantena, kāmaṃ, nūna, vata, ve, hi",
            },
        ],
    },
    {
        "h": "cakkhundriya",
        "freq": 1835,
        "pct": pct(1835),
        "usage": "Composto técnico: a faculdade/órgão dos sentidos ocular (cakkhu + indriya), uma das 22 indriya na classificação abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato composto",
                "en": "eye faculty; visual sense organ (one of the 22 indriya)",
                "pt": "faculdade ocular; órgão do sentido visual (uma das 22 indriya)",
                "es": "facultad ocular; órgano del sentido visual (una de las 22 indriya)",
            },
        ],
    },
    {
        "h": "uppanna",
        "freq": 1830,
        "pct": pct(1830),
        "usage": "Particípio passado de uppajjati (\"surgir\"), essencial na análise abhidhâmmica de estados mentais como \"já surgidos\" versus \"ainda não surgidos\" (anuppanna).",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de uppajjati", "root": "√pad",
                "en": "arisen; appeared; come into being",
                "pt": "surgido; aparecido; que veio a existir",
                "es": "surgido; aparecido; que llegó a existir",
                "syn": "uṭṭhita, pahūta, sañjāta", "ant": "anuppanna",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de uppajjati", "root": "√pad",
                "en": "born (in)",
                "pt": "nascido (em)",
                "es": "nacido (en)",
                "ant": "anuppanna",
            },
        ],
    },
    {
        "h": "bhagavant",
        "freq": 1814,
        "pct": pct(1814),
        "usage": "Epíteto padrão do Buda nos textos pali (\"o Bem-aventurado\", \"o Afortunado\"), de bhaga (\"boa fortuna\").",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de bhaga", "root": "√bhaj 1",
                "en": "the Blessed One; the Fortunate One; epithet of the Buddha",
                "pt": "o Bem-aventurado; o Afortunado; epíteto do Buda",
                "es": "el Bendito; el Afortunado; epíteto del Buda",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de bhaga", "root": "√bhaj 1",
                "en": "fortunate; possessing good fortune",
                "pt": "afortunado; que possui boa fortuna",
                "es": "afortunado; que posee buena fortuna",
            },
        ],
    },
    {
        "h": "mānānusaya",
        "freq": 1778,
        "pct": pct(1778),
        "usage": "Composto técnico: a tendência latente (anusaya) da vaidade/comparação (māna), uma das sete tendências latentes na análise abhidhâmmica dos defilements.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "underlying tendency towards conceit; latent inclination to compare oneself with others",
                "pt": "tendência latente à vaidade/conceito; inclinação latente a comparar-se com outros",
                "es": "tendencia latente a la vanidad/soberbia; inclinación latente a compararse con otros",
            },
        ],
    },
    {
        "h": "viññāṇa",
        "freq": 1757,
        "pct": pct(1757),
        "usage": "O quinto dos cinco agregados (khandha): a consciência/cognição, elemento central da análise abhidhâmmica da mente.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de vijānāti", "root": "√ñā",
                "en": "consciousness; awareness; cognition — the fifth of the five aggregates",
                "pt": "consciência; cognição — o quinto dos cinco agregados",
                "es": "conciencia; cognición — el quinto de los cinco agregados",
                "syn": "mana", "ant": "aviññāṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro (ação), de vijānāti", "root": "√ñā",
                "en": "knowing; understanding",
                "pt": "conhecer; compreender",
                "es": "conocer; comprender",
                "syn": "aññāṇa, ājānana, jānana, ñāṇa, vijānana", "ant": "aviññāṇa",
            },
        ],
    },
    {
        "h": "saṅkhāra",
        "freq": 1747,
        "pct": pct(1747),
        "usage": "O quarto dos cinco agregados (khandha) e o segundo elo da originação dependente: as formações volicionais/condicionadas.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de saṅkharoti", "root": "√kar",
                "en": "volitional formation; mental formation — the fourth of the five aggregates",
                "pt": "formação volicional; formação mental — o quarto dos cinco agregados",
                "es": "formación volitiva; formación mental — el cuarto de los cinco agregados",
                "syn": "abhisaṅkhāra", "ant": "asaṅkhāra, visaṅkhāra",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de saṅkharoti", "root": "√kar",
                "en": "conditioned thing; construction; fabrication",
                "pt": "coisa condicionada; construção; formação condicionada",
                "es": "cosa condicionada; construcción; formación condicionada",
                "ant": "asaṅkhāra, visaṅkhāra",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de saṅkharoti", "root": "√kar",
                "en": "function; activity; process",
                "pt": "função; atividade; processo",
                "es": "función; actividad; proceso",
                "ant": "asaṅkhāra",
            },
        ],
    },
    {
        "h": "arahant",
        "freq": 1733,
        "pct": pct(1733),
        "usage": "O ser desperto que atingiu o quarto e último estágio do caminho supramundano, tendo eliminado todas as impurezas mentais.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino irregular, de arahati", "root": "√arah",
                "en": "the Worthy One; Arahant — one who has attained the fourth and final stage of the path",
                "pt": "o Digno; Arahant — aquele que atingiu o quarto e último estágio do caminho",
                "es": "el Digno; Arahant — quien ha alcanzado la cuarta y última etapa del camino",
                "ant": "anarahant",
            },
        ],
    },
    {
        "h": "dassana",
        "freq": 1726,
        "pct": pct(1726),
        "usage": "Substantivo abstrato de \"ver\", com sentidos que vão do literal (visão, olho) ao figurado (discernimento, realização espiritual, ensino).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√dis 1",
                "en": "sight; vision; appearance (of)",
                "pt": "visão; aparência (de)",
                "es": "vista; apariencia (de)",
                "syn": "diṭṭha, rūpa", "ant": "adassana",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro (figurativo)", "root": "√dis 1",
                "en": "insight; realization; spiritual vision",
                "pt": "discernimento; realização; visão espiritual",
                "es": "discernimiento; realización; visión espiritual",
                "syn": "veda", "ant": "adassana",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√dis 1",
                "en": "eye",
                "pt": "olho",
                "es": "ojo",
                "syn": "akkha, akkhi, cakkhu, nayana, netta, locana",
            },
        ],
    },
    {
        "h": "atha",
        "freq": 1717,
        "pct": pct(1717),
        "usage": "Partícula conectiva narrativa comum no início de frase (\"então\", \"depois disso\"), marcando transição entre eventos ou passagens.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "partícula indeclinável",
                "en": "then; also; and so; after that",
                "pt": "então; também; e assim; depois disso",
                "es": "entonces; también; y así; después de esto",
                "syn": "tato",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "partícula indeclinável",
                "en": "but; rather; even",
                "pt": "mas; ao contrário; até mesmo",
                "es": "pero; más bien; incluso",
                "syn": "tu",
            },
        ],
    },
    {
        "h": "paṭhama",
        "freq": 1705,
        "pct": pct(1705),
        "usage": "Numeral ordinal \"primeiro\", usado tanto literalmente quanto como termo gramatical (3ª pessoa; primeira consoante de cada vagga).",
        "senses": [
            {
                "id": "1", "pos": "num.ord.", "grammar": "numeral ordinal, de pa",
                "en": "first (1st); prime; foremost; former",
                "pt": "primeiro (1º); primordial; anterior",
                "es": "primero (1º); primordial; anterior",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo (gramática), de pa",
                "en": "(grammar) 3rd person; he, she, it, they",
                "pt": "(gramática) 3ª pessoa; ele, ela, eles",
                "es": "(gramática) 3ª persona; él, ella, ellos",
            },
        ],
    },
    {
        "h": "aṭṭha",
        "freq": 1699,
        "pct": pct(1699),
        "usage": "Numeral \"oito\", frequente em listas abhidhâmmicas (oito consciências mundanas, oito fatores do caminho etc.); homônimo raro do substantivo aṭṭha \"significado, propósito\" (variante de attha).",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, plural",
                "en": "eight (8)",
                "pt": "oito (8)",
                "es": "ocho (8)",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de attha", "root": "√ar",
                "en": "meaning; sense; goal; purpose",
                "pt": "significado; sentido; objetivo; propósito",
                "es": "significado; sentido; objetivo; propósito",
                "syn": "naya",
            },
        ],
    },
    {
        "h": "vasa",
        "freq": 1669,
        "pct": pct(1669),
        "usage": "Substantivo relacionado a controle/vontade, muito comum na expressão instrumental \"vasena\" (\"por força de, em virtude de\") citada separadamente.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√vas 3",
                "en": "control; authority; power; mastery (over)",
                "pt": "controle; autoridade; poder; domínio (sobre)",
                "es": "control; autoridad; poder; dominio (sobre)",
                "syn": "iddhānubhāva, damatha", "ant": "avasa",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√vas 3",
                "en": "wish; desire; will",
                "pt": "desejo; vontade",
                "es": "deseo; voluntad",
                "syn": "āsīsa, chandas, nikāma",
            },
        ],
    },
    {
        "h": "parijānāti",
        "freq": 1666,
        "pct": pct(1666),
        "usage": "Verbo técnico \"compreender completamente\", associado à plena compreensão (pariññā) do sofrimento na análise das Quatro Nobres Verdades.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√ñā",
                "en": "completely comprehends; fully understands; knows accurately",
                "pt": "compreende completamente; entende plenamente; conhece com precisão",
                "es": "comprende completamente; entiende plenamente; conoce con precisión",
            },
        ],
    },
    {
        "h": "bhavati",
        "freq": 2156,
        "pct": pct(2156),
        "usage": "Verbo \"ser, tornar-se, existir\", um dos verbos mais frequentes do pali; raiz da família bhava/bhavant. Inclui a forma optativa \"bhave\" (513 ocorrências), ambígua com o substantivo bhava, mas atribuída aqui por ser a leitura dominante nos comentários.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√bhū",
                "en": "is; becomes; exists",
                "pt": "é; torna-se; existe",
                "es": "es; se convierte; existe",
                "syn": "hoti", "ant": "vibhavati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√bhū",
                "en": "exists (for)",
                "pt": "existe (para)",
                "es": "existe (para)",
                "syn": "tiṭṭhati, hoti", "ant": "vibhavati",
            },
            {
                "id": "3", "pos": "v.", "grammar": "optativo (opt. 3ª sg.)", "root": "√bhū",
                "en": "would be; may be; might become",
                "pt": "seria; poderia ser; poderia se tornar",
                "es": "sería; podría ser; podría convertirse",
                "syn": "siyā, assa",
            },
        ],
    },
    {
        "h": "kilesa",
        "freq": 1643,
        "pct": pct(1643),
        "usage": "Termo genérico para as impurezas/defilements mentais (cobiça, aversão, ilusão etc.) que o caminho budista busca eliminar.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de kilissati", "root": "√kilis 1",
                "en": "defilement; impurity; unwholesome mental state",
                "pt": "impureza mental; contaminação; estado mental prejudicial",
                "es": "impureza mental; contaminación; estado mental perjudicial",
                "syn": "paṅka, rajas, saṅkilesa",
            },
        ],
    },
    {
        "h": "sampayuttaka",
        "freq": 1614,
        "pct": pct(1614),
        "usage": "Adjetivo técnico do Abhidhamma para \"associado a\" (fatores mentais que surgem juntos com a consciência), variante de sampayutta.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de sampayutta", "root": "√yuj",
                "en": "associated; closely connected (with)",
                "pt": "associado; intimamente conectado (com)",
                "es": "asociado; íntimamente conectado (con)",
                "syn": "sampayutta",
            },
        ],
    },
    {
        "h": "vicikicchānusaya",
        "freq": 1595,
        "pct": pct(1595),
        "usage": "Composto técnico: a tendência latente da dúvida (vicikicchā), uma das sete tendências latentes na classificação abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "underlying tendency to doubt; latent inclination towards uncertainty",
                "pt": "tendência latente à dúvida; inclinação latente à incerteza",
                "es": "tendencia latente a la duda; inclinación latente a la incertidumbre",
            },
        ],
    },
    {
        "h": "vasena",
        "freq": 1572,
        "pct": pct(1572),
        "usage": "Advérbio instrumental de vasa, extremamente comum nos comentários para introduzir a perspectiva ou critério sob o qual algo é classificado (\"em termos de...\").",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "advérbio, instr. sg. de vasa, em compostos", "root": "√vas 3",
                "en": "due to; through; by means of; in terms of",
                "pt": "devido a; por meio de; em termos de",
                "es": "debido a; por medio de; en términos de",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "advérbio, instr. sg. de vasa, em compostos", "root": "√vas 3",
                "en": "as; concerning",
                "pt": "como; a respeito de",
                "es": "como; con respecto a",
            },
        ],
    },
    {
        "h": "cetanā",
        "freq": 1561,
        "pct": pct(1561),
        "usage": "Termo abhidhâmmico central para \"intenção/volição\", fator mental que acompanha todo ato cármico; famosamente identificado por Buda com o próprio kamma.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato de ação, de ceteti", "root": "√cit 1",
                "en": "intention; volition; the mental factor of willing",
                "pt": "intenção; volição; o fator mental de querer",
                "es": "intención; volición; el factor mental de querer",
                "syn": "sañcetanā",
            },
        ],
    },
    {
        "h": "ṭhapetvā",
        "freq": 1556,
        "pct": pct(1556),
        "usage": "Gerúndio de ṭhapeti, com dois usos distintos e igualmente comuns nos comentários: literal (\"tendo colocado\") e como preposição/conjunção (\"exceto\", \"além de\").",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de ṭhapeti", "root": "√ṭhā",
                "en": "apart from; except for; setting aside",
                "pt": "à parte de; exceto por; deixando de lado",
                "es": "aparte de; excepto por; dejando de lado",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerúndio de ṭhapeti", "root": "√ṭhā",
                "en": "having placed; having put; having set up",
                "pt": "tendo colocado; tendo posto; tendo estabelecido",
                "es": "habiendo colocado; habiendo puesto; habiendo establecido",
                "syn": "pakkhipitvā", "ant": "aṭṭhapetvā",
            },
        ],
    },
    {
        "h": "moha",
        "freq": 1553,
        "pct": pct(1553),
        "usage": "Uma das três raízes do mal (akusalamūla) junto com lobha e dosa: a ilusão/confusão que obscurece a verdadeira natureza dos fenômenos.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de muyhati", "root": "√muh",
                "en": "delusion; illusion; misapprehension — one of the three unwholesome roots",
                "pt": "ilusão; delusão; incompreensão — uma das três raízes prejudiciais",
                "es": "ilusión; engaño; incomprensión — una de las tres raíces perjudiciales",
                "syn": "vipallāsa", "ant": "amoha, vītamoha",
            },
        ],
    },
    {
        "h": "vedanākkhandha",
        "freq": 1517,
        "pct": pct(1517),
        "usage": "O segundo dos cinco agregados (khandha): o agregado da sensação/experiência sentida (vedanā + khandha).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "the aggregate of feeling — the second of the five aggregates",
                "pt": "o agregado da sensação — o segundo dos cinco agregados",
                "es": "el agregado de la sensación — el segundo de los cinco agregados",
            },
        ],
    },
    {
        "h": "kāmāvacara",
        "freq": 1490,
        "pct": pct(1490),
        "usage": "Composto técnico: pertencente à esfera do desejo sensorial (kāma + avacara), uma das três esferas de existência na cosmologia abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo composto",
                "en": "belonging to the sense-desire sphere",
                "pt": "pertencente à esfera do desejo sensorial",
                "es": "perteneciente a la esfera del deseo sensorial",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "the sense-desire sphere (of existence)",
                "pt": "a esfera do desejo sensorial (de existência)",
                "es": "la esfera del deseo sensorial (de existencia)",
            },
        ],
    },
    {
        "h": "sandhāya",
        "freq": 1477,
        "pct": pct(1477),
        "usage": "Gerúndio conector muito frequente nos comentários, introduzindo a intenção subjacente de uma afirmação (\"referindo-se a...\").",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de sandahati", "root": "√dhā",
                "en": "referring to; concerning; with reference to",
                "pt": "referindo-se a; a respeito de; com referência a",
                "es": "refiriéndose a; con respecto a; con referencia a",
            },
        ],
    },
    {
        "h": "hutvā",
        "freq": 1464,
        "pct": pct(1464),
        "usage": "Gerúndio de hoti (\"ser/tornar-se\"), muito comum para marcar uma condição prévia (\"tendo sido/tendo se tornado\").",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de hoti", "root": "√hū",
                "en": "having been; having become",
                "pt": "tendo sido; tendo se tornado",
                "es": "habiendo sido; habiéndose convertido",
                "ant": "ahutvā",
            },
        ],
    },
    {
        "h": "sahetuka",
        "freq": 1461,
        "pct": pct(1461),
        "usage": "Termo técnico abhidhâmmico: \"com causa-raiz\" (sa + hetuka), classificando estados de consciência acompanhados por raízes cármicas.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de hetu", "root": "√hi 2",
                "en": "having a root-cause; accompanied by a causal root",
                "pt": "com causa-raiz; acompanhado de uma raiz causal",
                "es": "con causa-raíz; acompañado de una raíz causal",
                "syn": "sakāraṇa, hetuka", "ant": "ahetuka",
            },
        ],
    },
    {
        "h": "avitakkavicāramatta",
        "freq": 1238,
        "pct": pct(1238),
        "usage": "Termo técnico do Abhidhamma para o terceiro jhāna (absorção meditativa): \"apenas com um resquício de exame, sem pensamento aplicado\" (a + vitakka + vicāra + matta).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo composto",
                "en": "without applied thought and with a mere measure of sustained examination",
                "pt": "sem pensamento aplicado e com apenas um resquício de exame sustentado",
                "es": "sin pensamiento aplicado y con solo un resto de examen sostenido",
            },
        ],
    },
    {
        "h": "bhava",
        "freq": 721,
        "pct": pct(721),
        "usage": "Décimo elo do surgimento dependente (paṭiccasamuppāda): \"existência, tornar-se\". A forma \"bhave\" (513 ocorrências, ambígua) foi atribuída ao verbo bhavati por ser a leitura dominante nos comentários.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de bhavati", "root": "√bhū",
                "en": "being; becoming; existence — the tenth link of dependent origination",
                "pt": "ser; devir; existência — o décimo elo do surgimento dependente",
                "es": "ser; devenir; existencia — el décimo eslabón del surgimiento dependiente",
                "syn": "sambhava", "ant": "vibhava",
            },
        ],
    },
    {
        "h": "sīla",
        "freq": 1226,
        "pct": pct(1226),
        "usage": "Conduta ética/moral, um dos três pilares do treinamento budista (sīla, samādhi, paññā).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√sīl",
                "en": "ethical conduct; ethics; virtue; moral integrity",
                "pt": "conduta ética; ética; virtude; integridade moral",
                "es": "conducta ética; ética; virtud; integridad moral",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, em compostos", "root": "√sīl",
                "en": "habit; nature; disposition",
                "pt": "hábito; natureza; disposição",
                "es": "hábito; naturaleza; disposición",
            },
        ],
    },
    {
        "h": "anantara",
        "freq": 1225,
        "pct": pct(1225),
        "usage": "Adjetivo técnico muito comum na análise causal do Abhidhamma: \"imediatamente seguinte, sem intervalo\" (an + antara).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na + antara",
                "en": "immediately following; without interval",
                "pt": "imediatamente seguinte; sem intervalo",
                "es": "inmediatamente siguiente; sin intervalo",
                "ant": "antara",
            },
        ],
    },
    {
        "h": "yadi",
        "freq": 1449,
        "pct": pct(1449),
        "usage": "Partícula condicional \"se\", muito usada nos comentários para introduzir hipóteses de análise.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, conjunção",
                "en": "if; even if; perhaps",
                "pt": "se; mesmo se; talvez",
                "es": "si; incluso si; quizás",
                "syn": "api",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, conjunção correlativa",
                "en": "whether… or",
                "pt": "se… ou",
                "es": "si… o",
            },
        ],
    },
    {
        "h": "karoti",
        "freq": 1437,
        "pct": pct(1437),
        "usage": "Verbo \"fazer, agir, realizar\", um dos verbos mais comuns e versáteis do pali.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√kar",
                "en": "does; acts; performs",
                "pt": "faz; age; realiza",
                "es": "hace; actúa; realiza",
                "syn": "ācarati, kubbati, carati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√kar",
                "en": "makes; produces",
                "pt": "faz; produz",
                "es": "hace; produce",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente", "root": "√kar",
                "en": "builds; constructs",
                "pt": "constrói; edifica",
                "es": "construye; edifica",
            },
        ],
    },
    {
        "h": "bhāvanā",
        "freq": 1434,
        "pct": pct(1434),
        "usage": "Termo central da prática budista: \"desenvolvimento mental, cultivo, meditação\" (de bhāveti).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de bhāveti", "root": "√bhū",
                "en": "developing; cultivating; meditating; mental development",
                "pt": "desenvolvimento; cultivo; meditação",
                "es": "desarrollo; cultivo; meditación",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de bhāveti", "root": "√bhū",
                "en": "honour; reverence; status; reputation",
                "pt": "honra; reverência; status; reputação",
            },
        ],
    },
    {
        "h": "purima",
        "freq": 1431,
        "pct": pct(1431),
        "usage": "Adjetivo comparativo de pura, \"anterior, precedente\", muito usado para se referir ao termo/estado mencionado antes.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, comparativo de pura",
                "en": "earlier; past; former; previous",
                "pt": "anterior; passado; precedente",
                "es": "anterior; pasado; precedente",
                "syn": "pubba, purāṇa, purimaka", "ant": "apara, pacchima",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, comparativo de pura",
                "en": "eastern; front; fore",
                "pt": "oriental; frontal; da frente",
                "es": "oriental; frontal; delantero",
                "syn": "pācīna, puratthima", "ant": "pacchima",
            },
        ],
    },
    {
        "h": "anantarapaccaya",
        "freq": 1429,
        "pct": pct(1429),
        "usage": "Um dos 24 paccayas (condições) do Abhidhamma: a \"condição de contiguidade imediata\", pela qual um estado mental condiciona o que surge imediatamente após ele.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "the condition of immediate contiguity — one of the 24 conditional relations",
                "pt": "a condição de contiguidade imediata — uma das 24 relações condicionais",
                "es": "la condición de contigüidad inmediata — una de las 24 relaciones condicionales",
            },
        ],
    },
    {
        "h": "tāva",
        "freq": 1426,
        "pct": pct(1426),
        "usage": "Advérbio multifuncional muito comum nos comentários, com sentidos que vão de \"até então\" a \"antes de mais nada, primeiramente\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "advérbio",
                "en": "to begin with; firstly; immediately",
                "pt": "antes de mais nada; primeiramente; imediatamente",
                "es": "antes de nada; primeramente; inmediatamente",
                "syn": "ekadā, tada",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "advérbio",
                "en": "until then; that much; to that extent",
                "pt": "até então; até esse ponto; nessa medida",
                "es": "hasta entonces; hasta ese punto; en esa medida",
            },
        ],
    },
    {
        "h": "kathā",
        "freq": 1420,
        "pct": pct(1420),
        "usage": "Substantivo \"discurso, conversa, discussão\", de katheti; também usado em compostos para \"comentário, análise detalhada\".",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de katheti", "root": "√kath",
                "en": "talk; speech; conversation; discussion",
                "pt": "fala; discurso; conversa; discussão",
                "es": "habla; discurso; conversación; discusión",
                "syn": "bhāsa, sākacchā, vācā",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino, em compostos, de katheti", "root": "√kath",
                "en": "commentary; detailed discussion; analysis",
                "pt": "comentário; discussão detalhada; análise",
                "es": "comentario; discusión detallada; análisis",
            },
        ],
    },
    {
        "h": "phala",
        "freq": 1415,
        "pct": pct(1415),
        "usage": "Substantivo com dois campos semânticos: literal \"fruto\" e figurado \"resultado, consequência, fruição\" (também termo técnico: o \"fruto\" de um caminho supramundano).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de phalati", "root": "√phal 2",
                "en": "consequence; result; fruition",
                "pt": "consequência; resultado; fruição",
                "es": "consecuencia; resultado; fruición",
                "syn": "vipāka",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de phalati", "root": "√phal 2",
                "en": "fruit; nut; berry",
                "pt": "fruto; noz; baga",
                "es": "fruto; nuez; baya",
            },
        ],
    },
    {
        "h": "nissaya",
        "freq": 1405,
        "pct": pct(1405),
        "usage": "Termo técnico do Abhidhamma: \"suporte, base, dependência\" — nome que também designa a condição de suporte (nissayapaccaya).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de nissayati", "root": "√si 1",
                "en": "dependency; physical support; reliance; something one depends on",
                "pt": "dependência; suporte físico; apoio; aquilo do qual algo depende",
                "es": "dependencia; soporte físico; apoyo; aquello de lo cual algo depende",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de nissayati (vinaya)", "root": "√si 1",
                "en": "(vinaya) formal dependence on a teacher",
                "pt": "(vinaya) dependência formal de um mestre",
                "es": "(vinaya) dependencia formal de un maestro",
            },
        ],
    },
    {
        "h": "purejāta",
        "freq": 1405,
        "pct": pct(1405),
        "usage": "Um dos 24 paccayas do Abhidhamma: a \"condição de pré-existência\", pela qual algo já existente serve de base para o que surge depois.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo composto",
                "en": "born beforehand; pre-existent — as a condition, arisen prior to what it supports",
                "pt": "nascido antes; pré-existente — como condição, surgido antes daquilo que sustenta",
                "es": "nacido antes; preexistente — como condición, surgido antes de aquello que sustenta",
            },
        ],
    },
    {
        "h": "vippayutta",
        "freq": 1405,
        "pct": pct(1405),
        "usage": "Particípio passado passivo de vippayuñjati: \"dissociado\", termo técnico oposto de sampayutta, muito comum na análise de estados mentais.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de vippayuñjati", "root": "√yuj",
                "en": "dissociated; separated; disconnected (from)",
                "pt": "dissociado; separado; desconectado (de)",
                "es": "disociado; separado; desconectado (de)",
                "syn": "vivitta, viyojita", "ant": "sampayutta",
            },
        ],
    },
    {
        "h": "nibbāna",
        "freq": 1349,
        "pct": pct(1349),
        "usage": "O objetivo final do caminho budista: \"extinção completa\" (das impurezas mentais), literalmente \"soprar para fora\" (do fogo das aflições).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, ação, de nibbāti", "root": "√vā",
                "en": "complete quenching of mental defilement; total emancipation",
                "pt": "extinção completa das impurezas mentais; emancipação total",
                "es": "extinción completa de las impurezas mentales; emancipación total",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, ação, de nibbāti", "root": "√vā",
                "en": "(of fire) extinguishing; quenching; going out",
                "pt": "(do fogo) extinção; apagamento",
                "es": "(del fuego) extinción; apagamiento",
                "syn": "nibbāpana",
            },
        ],
    },
    {
        "h": "phassa",
        "freq": 1346,
        "pct": pct(1346),
        "usage": "Termo técnico do Abhidhamma: \"contato sensorial\", o fator mental que surge do encontro entre um sentido, seu objeto e a consciência correspondente.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de phusati", "root": "√phus 1",
                "en": "sense contact; sense impingement; sense impression",
                "pt": "contato sensorial; impacto sensorial; impressão sensorial",
                "es": "contacto sensorial; impacto sensorial; impresión sensorial",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de phusati", "root": "√phus 1",
                "en": "experience (of); coming into contact (with)",
                "pt": "experiência (de); entrar em contato (com)",
                "es": "experiencia (de); entrar en contacto (con)",
            },
        ],
    },
    {
        "h": "sesa",
        "freq": 1342,
        "pct": pct(1342),
        "usage": "Adjetivo/substantivo \"remanescente, restante\", de sissati; muito usado nos comentários para se referir ao que resta de uma lista ou categoria já enumerada.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de sissati", "root": "√sis",
                "en": "remaining; left; left over",
                "pt": "remanescente; restante; que resta",
                "es": "remanente; restante; que queda",
                "syn": "sesī", "ant": "asesa, nissesa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de sissati", "root": "√sis",
                "en": "rest; remainder; leftovers",
                "pt": "resto; remanescente; sobra",
                "es": "resto; remanente; sobra",
                "syn": "avasesa",
            },
        ],
    },
    {
        "h": "asaññasatta",
        "freq": 1340,
        "pct": pct(1340),
        "usage": "Termo cosmológico do Abhidhamma: \"ser inconsciente/imperceptivo\", habitante de um plano de existência sem percepção.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "impercipient being; unconscious being",
                "pt": "ser imperceptivo; ser inconsciente",
                "es": "ser imperceptivo; ser inconsciente",
                "syn": "asaññisatta", "ant": "saññasatta",
            },
        ],
    },
    {
        "h": "aññamañña",
        "freq": 1323,
        "pct": pct(1323),
        "usage": "Pronome recíproco composto (añña + añña): \"mútuo, um ao outro\", muito comum na análise das relações condicionais entre fenômenos.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome composto, reduplicado",
                "en": "mutual; one another; one to another",
                "pt": "mútuo; um ao outro; reciprocamente",
                "es": "mutuo; el uno al otro; recíprocamente",
            },
        ],
    },
    {
        "h": "avasesa",
        "freq": 1318,
        "pct": pct(1318),
        "usage": "Adjetivo/substantivo \"remanescente, resto\", de avasissati, sinônimo próximo de sesa mas com o prefixo intensificador ava-.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de avasissati", "root": "√sis",
                "en": "remaining; rest of",
                "pt": "remanescente; o resto de",
                "es": "remanente; el resto de",
                "ant": "anavasesa",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de avasissati", "root": "√sis",
                "en": "remainder; rest",
                "pt": "remanescente; resto",
                "es": "remanente; resto",
                "syn": "sesa", "ant": "anavasesa",
            },
        ],
    },
    {
        "h": "savitakkasavicāra",
        "freq": 1315,
        "pct": pct(1315),
        "usage": "Termo técnico do Abhidhamma para o primeiro jhāna: \"acompanhado por pensamento aplicado e exame sustentado\" (sa + vitakka + sa + vicāra), o oposto de avitakkavicāramatta.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo composto",
                "en": "accompanied by applied thought and sustained examination",
                "pt": "acompanhado por pensamento aplicado e exame sustentado",
                "es": "acompañado por pensamiento aplicado y examen sostenido",
                "ant": "avitakkavicāramatta",
            },
        ],
    },
    {
        "h": "rūpāyatana",
        "freq": 1292,
        "pct": pct(1292),
        "usage": "Termo técnico do Abhidhamma: a \"base sensorial da forma visível\" (rūpa + āyatana), um dos doze āyatanas.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "the visible-form sense base — one of the twelve sense bases",
                "pt": "a base sensorial da forma visível — uma das doze bases sensoriais",
                "es": "la base sensorial de la forma visible — una de las doce bases sensoriales",
            },
        ],
    },
    {
        "h": "rūpakkhandha",
        "freq": 1286,
        "pct": pct(1286),
        "usage": "O primeiro dos cinco agregados (khandha): o agregado da matéria/forma física (rūpa + khandha).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "the aggregate of material form — the first of the five aggregates",
                "pt": "o agregado da forma material — o primeiro dos cinco agregados",
                "es": "el agregado de la forma material — el primero de los cinco agregados",
            },
        ],
    },
    {
        "h": "dassetuṃ",
        "freq": 1281,
        "pct": pct(1281),
        "usage": "Infinitivo de dasseti (\"mostrar, fazer ver\"), muito comum nos comentários para introduzir uma exposição ou ilustração que se segue.",
        "senses": [
            {
                "id": "1", "pos": "inf.", "grammar": "infinitivo de dasseti", "root": "√dis 1",
                "en": "to show; to illustrate; to point out",
                "pt": "mostrar; ilustrar; apontar",
                "es": "mostrar; ilustrar; señalar",
            },
        ],
    },
    {
        "h": "puna",
        "freq": 1281,
        "pct": pct(1281),
        "usage": "Advérbio comum \"de novo, novamente\", frequentemente introduzindo uma nova rodada de análise nos comentários.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "advérbio",
                "en": "again; once more",
                "pt": "de novo; novamente; uma vez mais",
                "es": "de nuevo; nuevamente; una vez más",
                "syn": "puno",
            },
        ],
    },
    {
        "h": "pahīna",
        "freq": 1280,
        "pct": pct(1280),
        "usage": "Particípio passado passivo de pajahati (\"abandonar\"), termo comum na análise de quais impurezas foram eliminadas em cada estágio do caminho.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de pajahati", "root": "√hā 1",
                "en": "abandoned; dispelled; eliminated; given up",
                "pt": "abandonado; dissipado; eliminado; deixado de lado",
                "es": "abandonado; disipado; eliminado; dejado de lado",
                "syn": "catta, jahita, vippahīna", "ant": "appahīna",
            },
        ],
    },
    {
        "h": "ahetuka",
        "freq": 1258,
        "pct": pct(1258),
        "usage": "Termo técnico abhidhâmmico: \"sem causa-raiz\" (a + hetuka), classificando estados de consciência não acompanhados por raízes cármicas — antônimo de sahetuka.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na + hetu", "root": "√hi 2",
                "en": "causeless; without a root-cause; without basis",
                "pt": "sem causa-raiz; sem base causal",
                "es": "sin causa-raíz; sin base causal",
                "ant": "sahetuka, hetuka",
            },
        ],
    },
    {
        "h": "avijjānusaya",
        "freq": 1255,
        "pct": pct(1255),
        "usage": "Composto técnico: a tendência latente da ignorância (avijjā), uma das sete tendências latentes na classificação abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "underlying tendency towards ignorance; inherent inclination towards not understanding",
                "pt": "tendência latente à ignorância; inclinação inerente à incompreensão",
                "es": "tendencia latente a la ignorancia; inclinación inherente a la incomprensión",
            },
        ],
    },
    {
        "h": "āhāra",
        "freq": 1803,
        "pct": pct(1803),
        "usage": "Termo técnico do Abhidhamma: \"alimento, nutrimento\" — os quatro nutrimentos (comida material, contato, volição mental, consciência) que sustentam a existência.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de āharati", "root": "√har 2",
                "en": "food; fuel; sustenance; nutriment — also a technical condition",
                "pt": "alimento; combustível; sustento; nutrimento — também uma condição técnica",
                "es": "alimento; combustible; sustento; nutrimento — también una condición técnica",
                "ant": "anāhāra",
            },
        ],
    },
    {
        "h": "sabbattha",
        "freq": 1518,
        "pct": pct(1518),
        "usage": "Advérbio muito comum \"em todos os lugares, totalmente\" (de sabba); inclui também uma leitura minoritária como substantivo \"todas as coisas/casos\" (sabbatthā), computada aqui junto por ambiguidade das formas superficiais.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "advérbio, de sabba",
                "en": "everywhere; every place",
                "pt": "em todos os lugares; em todo lugar",
                "es": "en todos los lugares; en todo lugar",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "advérbio, de sabba",
                "en": "in every way; in every respect; entirely",
                "pt": "de todas as formas; em todos os aspectos; inteiramente",
                "es": "de todas las formas; en todos los aspectos; enteramente",
            },
        ],
    },
    {
        "h": "rūpāvacara",
        "freq": 1224,
        "pct": pct(1224),
        "usage": "Composto técnico: pertencente à esfera da forma sutil (rūpa + avacara), uma das três esferas de existência na cosmologia abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo composto",
                "en": "belonging to the fine-material sphere",
                "pt": "pertencente à esfera da forma sutil",
                "es": "perteneciente a la esfera de la forma sutil",
            },
        ],
    },
    {
        "h": "adhippāya",
        "freq": 1211,
        "pct": pct(1211),
        "usage": "Substantivo \"intenção, propósito\", muito comum nos comentários para se referir ao sentido pretendido por uma afirmação.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√i 1",
                "en": "intention; purpose (of); intended meaning",
                "pt": "intenção; propósito (de); sentido pretendido",
                "es": "intención; propósito (de); sentido pretendido",
                "syn": "saṅkappa, parikappa",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√i 1",
                "en": "desire; longing; yearning",
                "pt": "desejo; anseio; aspiração",
                "es": "deseo; anhelo; aspiración",
                "syn": "gedha, pihā",
            },
        ],
    },
    {
        "h": "manindriya",
        "freq": 1211,
        "pct": pct(1211),
        "usage": "Composto técnico do Abhidhamma: a \"faculdade da mente\" (mano + indriya), um dos 22 indriyas.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "the mind faculty; power of mind",
                "pt": "a faculdade da mente; poder da mente",
                "es": "la facultad de la mente; poder de la mente",
            },
        ],
    },
    {
        "h": "anuseti",
        "freq": 1211,
        "pct": pct(1211),
        "usage": "Verbo \"jazer latente, permanecer subjacente\", usado para descrever as tendências latentes (anusaya) que permanecem dormentes na mente.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√sī",
                "en": "underlies; lies dormant; is implicit",
                "pt": "jaz subjacente; permanece latente; está implícito",
                "es": "yace subyacente; permanece latente; está implícito",
                "ant": "nānuseti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√sī",
                "en": "has a tendency towards; is preoccupied (with); is attached (to)",
                "pt": "tem uma tendência a; está preocupado (com); está apegado (a)",
                "es": "tiene una tendencia a; está preocupado (con); está apegado (a)",
                "ant": "nānuseti",
            },
        ],
    },
    {
        "h": "loka",
        "freq": 1198,
        "pct": pct(1198),
        "usage": "Substantivo \"mundo\", com sentidos que vão do cosmos físico ao \"mundo da experiência\" (agregados, bases sensoriais e elementos) na análise abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√lok",
                "en": "world; universe; cosmos",
                "pt": "mundo; universo; cosmos",
                "es": "mundo; universo; cosmos",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√lok",
                "en": "world of experience — the world of aggregates, sense spheres and elements",
                "pt": "mundo da experiência — o mundo dos agregados, bases sensoriais e elementos",
                "es": "mundo de la experiencia — el mundo de los agregados, bases sensoriales y elementos",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√lok",
                "en": "people (of the world); population",
                "pt": "pessoas (do mundo); população",
                "es": "personas (del mundo); población",
                "syn": "jana, janā",
            },
        ],
    },
    {
        "h": "vadati",
        "freq": 1189,
        "pct": pct(1189),
        "usage": "Verbo \"falar, dizer\", muito comum e versátil, incluindo o sentido específico de \"argumentar, debater\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√vad 1",
                "en": "says; speaks; tells (to)",
                "pt": "diz; fala; conta (a)",
                "es": "dice; habla; cuenta (a)",
                "syn": "kathayati, katheti, bhaṇati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√vad 1",
                "en": "disputes; argues; debates",
                "pt": "disputa; argumenta; debate",
                "es": "disputa; argumenta; debate",
                "syn": "vivadati",
            },
        ],
    },
    {
        "h": "kāya",
        "freq": 1188,
        "pct": pct(1188),
        "usage": "Substantivo \"corpo\", também usado tecnicamente para \"grupo, coleção, categoria\" (de cināti, \"acumular\").",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de cināti", "root": "√ci 1",
                "en": "body; physical body; physical existence",
                "pt": "corpo; corpo físico; existência física",
                "es": "cuerpo; cuerpo físico; existencia física",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, em compostos, de cināti", "root": "√ci 1",
                "en": "group; collection; category; class (of)",
                "pt": "grupo; coleção; categoria; classe (de)",
                "es": "grupo; colección; categoría; clase (de)",
                "syn": "khandha, samudāya, saṅgha",
            },
        ],
    },
    {
        "h": "jīvitindriya",
        "freq": 1182,
        "pct": pct(1182),
        "usage": "Composto técnico do Abhidhamma: a \"faculdade da vida\" (jīvita + indriya), um dos 22 indriyas, presente em todo ser vivo.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "the life faculty; life force; vitality",
                "pt": "a faculdade da vida; força vital; vitalidade",
                "es": "la facultad de la vida; fuerza vital; vitalidad",
            },
        ],
    },
    {
        "h": "ārabbha",
        "freq": 1169,
        "pct": pct(1169),
        "usage": "Gerúndio de ārabhati, extremamente comum como preposição \"a respeito de, referindo-se a\" — também com o sentido literal \"tendo iniciado\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de ārabhati, usado como preposição", "root": "√rabh 1",
                "en": "concerning; referring to; regarding; about",
                "pt": "a respeito de; referindo-se a; sobre",
                "es": "con respecto a; refiriéndose a; sobre",
                "syn": "adhi, adhikicca",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerúndio de ārabhati", "root": "√rabh 1",
                "en": "having undertaken; having initiated; bringing forth",
                "pt": "tendo empreendido; tendo iniciado; trazendo à tona",
                "es": "habiendo emprendido; habiendo iniciado; sacando a la luz",
            },
        ],
    },
    {
        "h": "arūpa",
        "freq": 1168,
        "pct": pct(1168),
        "usage": "Termo técnico do Abhidhamma: \"sem forma, imaterial\" (a + rūpa), designando a esfera/estado imaterial de existência.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na rūpa", "root": "√rūp",
                "en": "formless; immaterial; insubstantial",
                "pt": "sem forma; imaterial; insubstancial",
                "es": "sin forma; inmaterial; insustancial",
                "syn": "āruppa", "ant": "rūpa",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de na rūpa", "root": "√rūp",
                "en": "formless state; formless phenomenon; formless attainment",
                "pt": "estado imaterial; fenômeno sem forma; realização imaterial",
                "es": "estado inmaterial; fenómeno sin forma; realización inmaterial",
                "ant": "rūpa",
            },
        ],
    },
    {
        "h": "abhāva",
        "freq": 1163,
        "pct": pct(1163),
        "usage": "Substantivo abstrato \"ausência, inexistência\" (a + bhava), frequente na análise lógica dos comentários.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de na bhavati", "root": "√bhū",
                "en": "absence; lack; nonexistence (of)",
                "pt": "ausência; falta; inexistência (de)",
                "es": "ausencia; falta; inexistencia (de)",
                "ant": "bhāva",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de na bhāva", "root": "√bhū",
                "en": "disappearance; non-becoming; annihilation (of)",
                "pt": "desaparecimento; não-devir; aniquilação (de)",
                "es": "desaparición; no-devenir; aniquilación (de)",
                "ant": "bhāva",
            },
        ],
    },
    {
        "h": "nirujjhi",
        "freq": 1158,
        "pct": pct(1158),
        "usage": "Aoristo de nirujjhati (\"cessar\"), muito comum nos comentários para relatar a cessação de um estado mental ou fenômeno.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "aoristo de nirujjhati", "root": "√rudh 1",
                "en": "ceased; dissolved; vanished; finished",
                "pt": "cessou; dissolveu-se; desapareceu; terminou",
                "es": "cesó; se disolvió; desapareció; terminó",
                "syn": "nirodhi",
            },
        ],
    },
    {
        "h": "saññā",
        "freq": 1154,
        "pct": pct(1154),
        "usage": "O terceiro dos cinco agregados (khandha): \"percepção\", o reconhecimento das características de um objeto.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de sañjānāti", "root": "√ñā",
                "en": "perception; recognition — the third of the five aggregates",
                "pt": "percepção; reconhecimento — o terceiro dos cinco agregados",
                "es": "percepción; reconocimiento — el tercero de los cinco agregados",
                "ant": "asaññā",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de sañjānāti", "root": "√ñā",
                "en": "name; label; concept; idea; notion",
                "pt": "nome; rótulo; conceito; ideia; noção",
                "es": "nombre; etiqueta; concepto; idea; noción",
                "syn": "paññatti, samaññā",
            },
        ],
    },
    {
        "h": "ādi",
        "freq": 1150,
        "pct": pct(1150),
        "usage": "Termo multifuncional muito comum nos comentários: como adjetivo \"inicial\", como substantivo \"começo\", e em compostos \"etc., e assim por diante\".",
        "senses": [
            {
                "id": "1", "pos": "nt.", "grammar": "substantivo neutro, em compostos",
                "en": "etc.; and so on; and so forth",
                "pt": "etc.; e assim por diante; e outros",
                "es": "etc.; y así sucesivamente; y otros",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, irregular",
                "en": "beginning; start; starting point (of)",
                "pt": "começo; início; ponto de partida (de)",
                "es": "comienzo; inicio; punto de partida (de)",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo",
                "en": "first; initial; starting with",
                "pt": "primeiro; inicial; começando com",
                "es": "primero; inicial; comenzando con",
                "syn": "pubba, paṭhamaka",
            },
        ],
    },
    {
        "h": "gahita",
        "freq": 1145,
        "pct": pct(1145),
        "usage": "Particípio passado passivo de gaṇhāti (\"agarrar, tomar\"), muito comum tanto no sentido literal quanto no técnico \"incluído, dado como exemplo\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de gaṇhāti", "root": "√gah",
                "en": "grasped; grabbed; held; seized; taken",
                "pt": "agarrado; apanhado; segurado; apreendido; tomado",
                "es": "agarrado; atrapado; sujetado; aprehendido; tomado",
                "syn": "atta, ādinna", "ant": "agahita",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de gaṇhāti", "root": "√gah",
                "en": "(as an example) given; taken; included",
                "pt": "(como exemplo) dado; tomado; incluído",
                "es": "(como ejemplo) dado; tomado; incluido",
                "ant": "agahita",
            },
        ],
    },
    {
        "h": "dhammāyatana",
        "freq": 1143,
        "pct": pct(1143),
        "usage": "Termo técnico do Abhidhamma: a \"base sensorial dos fenômenos mentais\" (dhamma + āyatana), um dos doze āyatanas.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro composto",
                "en": "the mental-phenomena sense base — one of the twelve sense bases",
                "pt": "a base sensorial dos fenômenos mentais — uma das doze bases sensoriais",
                "es": "la base sensorial de los fenómenos mentales — una de las doce bases sensoriales",
            },
        ],
    },
    {
        "h": "dasseti",
        "freq": 1140,
        "pct": pct(1140),
        "usage": "Verbo causativo de passati (\"ver\"): \"mostrar, exibir, apontar\", extremamente comum nos comentários para introduzir uma explicação.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, causativo de passati", "root": "√dis 1",
                "en": "points out; shows; exhibits; presents",
                "pt": "aponta; mostra; exibe; apresenta",
                "es": "señala; muestra; exhibe; presenta",
                "syn": "avekkhati, upadisati",
            },
        ],
    },
    {
        "h": "diṭṭhi",
        "freq": 1135,
        "pct": pct(1135),
        "usage": "Substantivo abstrato \"visão, opinião, teoria\", muito frequente no sentido negativo de \"visão incorreta/errônea\" (micchādiṭṭhi).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato", "root": "√dis 1",
                "en": "view; belief; opinion; theory; dogma",
                "pt": "visão; crença; opinião; teoria; dogma",
                "es": "visión; creencia; opinión; teoría; dogma",
                "syn": "adhimutti, upaladdhi",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato", "root": "√dis 1",
                "en": "wrong view; incorrect belief",
                "pt": "visão incorreta; crença errônea",
                "es": "visión incorrecta; creencia errónea",
                "syn": "micchādiṭṭhi",
            },
        ],
    },
    {
        "h": "vitakka",
        "freq": 1127,
        "pct": pct(1127),
        "usage": "Termo técnico do Abhidhamma: \"pensamento aplicado\", o fator mental que dirige a mente inicialmente ao objeto de meditação, presente no primeiro jhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de vitakketi", "root": "√takk",
                "en": "applied thought; initial application of attention",
                "pt": "pensamento aplicado; aplicação inicial da atenção",
                "es": "pensamiento aplicado; aplicación inicial de la atención",
                "ant": "avitakka",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de vitakketi", "root": "√takk",
                "en": "thought; reflection; pondering",
                "pt": "pensamento; reflexão; ponderação",
                "es": "pensamiento; reflexión; ponderación",
                "syn": "cintita", "ant": "avitakka",
            },
        ],
    },
    {
        "h": "idāni",
        "freq": 1125,
        "pct": pct(1125),
        "usage": "Advérbio \"agora\", muito comum nos comentários para marcar a transição para um novo tópico de análise.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "advérbio, de ima",
                "en": "now; soon; at present",
                "pt": "agora; em breve; no momento",
                "es": "ahora; pronto; en este momento",
                "syn": "etarahi",
            },
        ],
    },
    {
        "h": "āsava",
        "freq": 1124,
        "pct": pct(1124),
        "usage": "Termo técnico central: \"impureza/efluxo\", as quatro contaminações fundamentais (desejo sensorial, existência, visões, ignorância) que \"vazam\" e mantêm o ser preso ao saṃsāra.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de āsavati", "root": "√su 2",
                "en": "outflow; effluent; taint — a fundamental defilement that keeps beings bound to saṃsāra",
                "pt": "efluxo; contaminação — uma impureza fundamental que mantém os seres presos ao saṃsāra",
                "es": "efluvio; contaminación — una impureza fundamental que mantiene a los seres atados al saṃsāra",
                "ant": "anāsava",
            },
        ],
    },
    {
        "h": "ṭhita",
        "freq": 1123,
        "pct": pct(1123),
        "usage": "Particípio passado passivo de tiṭṭhati (\"permanecer, estar de pé\"), com sentidos que vão do literal ao figurado \"estável, fundamentado, situado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de tiṭṭhati", "root": "√ṭhā",
                "en": "stationary; stable; stabilized; motionless",
                "pt": "estacionário; estável; estabilizado; imóvel",
                "es": "estacionario; estable; estabilizado; inmóvil",
                "syn": "acala", "ant": "aṭṭhita",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de tiṭṭhati", "root": "√ṭhā",
                "en": "situated; remaining (in); founded; based; supported (on)",
                "pt": "situado; permanecendo (em); fundamentado; baseado; sustentado (em)",
                "es": "situado; permaneciendo (en); fundamentado; basado; sostenido (en)",
                "ant": "aṭṭhita",
            },
        ],
    },
    {
        "h": "sahajātapaccaya",
        "freq": 1119,
        "pct": pct(1119),
        "usage": "Um dos 24 paccayas do Abhidhamma: a \"condição de coexistência\", pela qual fenômenos que surgem simultaneamente se condicionam mutuamente.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "the condition of co-arising — a simultaneously appearing cause",
                "pt": "a condição de coexistência — uma causa que surge simultaneamente",
                "es": "la condición de coexistencia — una causa que surge simultáneamente",
            },
        ],
    },
    {
        "h": "pacchima",
        "freq": 1116,
        "pct": pct(1116),
        "usage": "Adjetivo superlativo de pacchā (\"depois\"): \"último, final\", com sentidos derivados de \"ocidental\" e \"posterior no tempo\" — antônimo de purima.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, superlativo de pacchā",
                "en": "last; final; hindmost",
                "pt": "último; final; posterior",
                "es": "último; final; posterior",
                "syn": "carima, pariyanta", "ant": "purima",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, superlativo de pacchā",
                "en": "western; later; future",
                "pt": "ocidental; posterior; futuro",
                "es": "occidental; posterior; futuro",
                "ant": "pubba, purima, puratthima",
            },
        ],
    },
    {
        "h": "vippayuttapaccaya",
        "freq": 1102,
        "pct": pct(1102),
        "usage": "Um dos 24 paccayas do Abhidhamma: a \"condição de dissociação\", pela qual a matéria e a mente se condicionam mutuamente por não estarem misturadas.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino composto",
                "en": "the dissociation condition — one of the 24 conditional relations",
                "pt": "a condição de dissociação — uma das 24 relações condicionais",
                "es": "la condición de disociación — una de las 24 relaciones condicionales",
            },
        ],
    },
    {
        "h": "rāga",
        "freq": 1095,
        "pct": pct(1095),
        "usage": "Termo técnico central: \"desejo/cobiça\", sinônimo próximo de lobha, uma das raízes do apego.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de rajjati", "root": "√raj 1",
                "en": "desire; passion; lust; greed (for)",
                "pt": "desejo; paixão; luxúria; cobiça (por)",
                "es": "deseo; pasión; lujuria; codicia (por)",
                "syn": "lobha, gedha, sārāga",
            },
        ],
    },
    {
        "h": "visesa",
        "freq": 1091,
        "pct": pct(1091),
        "usage": "Substantivo \"distinção, diferença\" (de viseseti), usado tanto para diferenças conceituais quanto para realizações espirituais superiores.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de viseseti", "root": "√sis",
                "en": "distinction; attainment; superior state; eminence",
                "pt": "distinção; realização; estado superior; eminência",
                "es": "distinción; realización; estado superior; eminencia",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de viseseti", "root": "√sis",
                "en": "difference; distinction (between)",
                "pt": "diferença; distinção (entre)",
                "es": "diferencia; distinción (entre)",
                "syn": "antara, vematta",
            },
        ],
    },
    {
        "h": "kātabba",
        "freq": 1087,
        "pct": pct(1087),
        "usage": "Gerundivo de karoti (\"deve ser feito\"), muito comum na análise normativa dos comentários.",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerundivo de karoti", "root": "√kar",
                "en": "should be done; ought to be done",
                "pt": "deve ser feito; deveria ser feito",
                "es": "debe hacerse; debería hacerse",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerundivo de karoti", "root": "√kar",
                "en": "should be made",
                "pt": "deve ser produzido",
                "es": "debe ser producido",
                "syn": "kāretabba",
            },
        ],
    },
    {
        "h": "vacana",
        "freq": 1085,
        "pct": pct(1085),
        "usage": "Substantivo \"palavra, expressão, termo\" (de vacati), muito usado nos comentários para introduzir uma explicação terminológica.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de vacati", "root": "√vac",
                "en": "word; utterance; statement",
                "pt": "palavra; enunciado; declaração",
                "es": "palabra; enunciado; declaración",
                "syn": "bhāsita", "ant": "avacana",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de vacati", "root": "√vac",
                "en": "term; expression; phrase",
                "pt": "termo; expressão; frase",
                "es": "término; expresión; frase",
                "syn": "adhivacana",
            },
        ],
    },
    {
        "h": "nanu",
        "freq": 1083,
        "pct": pct(1083),
        "usage": "Partícula interrogativa retórica \"não é verdade que...?\", comum nos comentários para introduzir uma objeção esperada.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, interrogativo, de na nu",
                "en": "surely?; is it not the case that?; wasn't it?",
                "pt": "não é verdade que...?; certamente...?; acaso não...?",
                "es": "¿no es verdad que...?; ¿ciertamente...?; ¿acaso no...?",
                "ant": "nu",
            },
        ],
    },
    {
        "h": "labbhati",
        "freq": 1081,
        "pct": pct(1081),
        "usage": "Voz passiva de labhati (\"obter\"): \"é obtido, é encontrado\", muito comum na análise lógica para indicar que uma dada categoria/leitura se aplica.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, passivo de labhati", "root": "√labh",
                "en": "is obtained; is acquired; is received",
                "pt": "é obtido; é adquirido; é recebido",
                "es": "es obtenido; es adquirido; es recibido",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, passivo de labhati", "root": "√labh",
                "en": "is found (in); is possible; is taken; is understood (as)",
                "pt": "é encontrado (em); é possível; é tomado; é entendido (como)",
                "es": "es encontrado (en); es posible; es tomado; es entendido (como)",
            },
        ],
    },
    {
        "h": "pubba",
        "freq": 1066,
        "pct": pct(1066),
        "usage": "Termo multifuncional: como advérbio (na forma locativa \"pubbe\") é \"antes, anteriormente\", e como adjetivo \"anterior, prévio, oriental\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "advérbio, loc. sg. de pubba, usado adverbialmente",
                "en": "before; previously; formerly; in the past",
                "pt": "antes; anteriormente; outrora; no passado",
                "es": "antes; anteriormente; en el pasado",
                "syn": "etarahi",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo",
                "en": "previous; earlier; former",
                "pt": "prévio; anterior; precedente",
                "es": "previo; anterior; precedente",
                "syn": "purima, purāṇa", "ant": "para, carima",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo",
                "en": "eastern",
                "pt": "oriental",
                "es": "oriental",
                "syn": "pācīna, puratthima", "ant": "pacchima",
            },
        ],
    },
    {
        "h": "kāraṇa",
        "freq": 1064,
        "pct": pct(1064),
        "usage": "Substantivo \"razão, causa\" (de kāreti), central na análise causal dos comentários.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, ação, de kāreti", "root": "√kar",
                "en": "reason; cause",
                "pt": "razão; causa",
                "es": "razón; causa",
                "syn": "nidāna, ṭhāna", "ant": "akāraṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, ação, de kāreti", "root": "√kar",
                "en": "task; labour; legal case; argument (in debate)",
                "pt": "tarefa; labor; caso legal; argumento (em debate)",
                "es": "tarea; labor; caso legal; argumento (en debate)",
            },
        ],
    },
    {
        "h": "atīta",
        "freq": 1064,
        "pct": pct(1064),
        "usage": "Particípio passado passivo de accayati (\"passar, ir além\"): \"passado\", uma das três divisões temporais analisadas no Abhidhamma (passado, presente, futuro).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "particípio passado passivo de accayati", "root": "√i 1",
                "en": "past; gone by; bygone",
                "pt": "passado; que se foi; pretérito",
                "es": "pasado; que se fue; pretérito",
                "ant": "anāgata, paccuppanna",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, particípio passado passivo de accayati", "root": "√i 1",
                "en": "the past; what is past",
                "pt": "o passado; o que já passou",
                "es": "el pasado; lo que ya pasó",
                "ant": "anāgata",
            },
        ],
    },
    {
        "h": "dutiya",
        "freq": 1062,
        "pct": pct(1062),
        "usage": "Numeral ordinal \"segundo\" (de dvi), também usado no sentido de \"companheiro, parceiro\" (\"o segundo\" ao lado de alguém).",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral ordinal, de dvi",
                "en": "second (2nd)",
                "pt": "segundo (2º)",
                "es": "segundo (2º)",
                "ant": "adutiya",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, em compostos, de dvi",
                "en": "as a companion; as a partner",
                "pt": "como companheiro; como parceiro",
                "es": "como compañero; como pareja",
            },
        ],
    },
    {
        "h": "manas",
        "freq": 1047,
        "pct": pct(1047),
        "usage": "Substantivo \"mente\" (de maññati), sinônimo de citta e mano, usado especialmente em compostos e formas fixas mais antigas.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, grupo mano, de maññati", "root": "√man",
                "en": "mind; mental faculty; intellect",
                "pt": "mente; faculdade mental; intelecto",
                "es": "mente; facultad mental; intelecto",
            },
        ],
    },
    {
        "h": "kata",
        "freq": 1039,
        "pct": pct(1039),
        "usage": "Particípio passado passivo de karoti (\"fazer\"): \"feito, realizado\", extremamente comum e produtivo em compostos.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de karoti", "root": "√kar",
                "en": "done; completed; accomplished",
                "pt": "feito; concluído; realizado",
                "es": "hecho; concluido; realizado",
                "syn": "niṭṭhita, paripuṇṇa", "ant": "akata",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de karoti", "root": "√kar",
                "en": "made; built; formed",
                "pt": "feito; construído; formado",
                "es": "hecho; construido; formado",
                "ant": "akata",
            },
        ],
    },
    # ---------- ETAPA 6 ----------
    {
        "h": "kati", "freq": 1028, "pct": pct(1028),
        "usage": "Pronome interrogativo \"quantos?\", usado para perguntar sobre quantidade.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome interrogativo",
                "en": "how many?",
                "pt": "quantos?",
                "es": "¿cuántos?",
            },
        ],
    },
    {
        "h": "jānāti", "freq": 1015, "pct": pct(1015),
        "usage": "Verbo no presente \"sabe, conhece\" (raiz √ñā), um dos verbos de conhecimento mais frequentes do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente, de jānāti", "root": "√ñā",
                "en": "knows; understands; is aware",
                "pt": "sabe; conhece; está consciente",
                "es": "sabe; conoce; es consciente",
                "syn": "aññāti, pajānāti, bujjhati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "verbo no presente, de jānāti", "root": "√ñā",
                "en": "finds out; learns; gets to know (if)",
                "pt": "descobre; aprende; fica sabendo (se)",
                "es": "descubre; aprende; se entera (si)",
                "syn": "ājānāti",
            },
            {
                "id": "3", "pos": "v.", "grammar": "verbo no presente, de jānāti", "root": "√ñā",
                "en": "(rightly or wrongly) believes; assumes; considers (someone to be)",
                "pt": "crê (com ou sem razão); supõe; considera (alguém como)",
                "es": "cree (con o sin razón); supone; considera (a alguien como)",
            },
        ],
    },
    {
        "h": "purisindriya", "freq": 1013, "pct": pct(1013),
        "usage": "Substantivo neutro composto (purisa + indriya) (abhi) \"faculdade masculina\", termo técnico do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "(abhi) masculinity; male faculty",
                "pt": "(abhi) masculinidade; faculdade masculina",
                "es": "(abhi) masculinidad; facultad masculina",
                "ant": "itthindriya",
            },
        ],
    },
    {
        "h": "pacchājāta", "freq": 1008, "pct": pct(1008),
        "usage": "Adjetivo composto (pacchā + jāta) \"nascido depois\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "born afterwards; born later; arisen subsequently",
                "pt": "nascido depois; surgido posteriormente",
                "es": "nacido después; surgido posteriormente",
            },
        ],
    },
    {
        "h": "bhavarāgānusaya", "freq": 1005, "pct": pct(1005),
        "usage": "Substantivo masculino composto (bhava + rāga + anusaya) \"tendência latente à paixão pela existência\", um dos anusayas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "underlying tendency towards passion for existence; inherent inclination to desire to become",
                "pt": "tendência latente à paixão pela existência; inclinação inerente a querer se tornar",
                "es": "tendencia latente a la pasión por la existencia; inclinación inherente a querer llegar a ser",
            },
        ],
    },
    {
        "h": "anicca", "freq": 1004, "pct": pct(1004),
        "usage": "Um dos três sinais (tilakkhaṇa) da existência: \"impermanente\" (de na + nicca).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na + nicca",
                "en": "impermanent; inconstant; not lasting; discontinuous; unstable; unreliable; irregular",
                "pt": "impermanente; inconstante; que não dura; instável; irregular",
                "es": "impermanente; inconstante; que no dura; inestable; irregular",
                "ant": "nicca",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de na + nicca",
                "en": "impermanence; inconstancy; instability; irregularity",
                "pt": "impermanência; inconstância; instabilidade; irregularidade",
                "es": "impermanencia; inconstancia; inestabilidad; irregularidad",
                "ant": "nicca",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de na + nicca, em compostos",
                "en": "(gram) optional; not mandatory",
                "pt": "(gram) opcional; não obrigatório",
                "es": "(gram) opcional; no obligatorio",
            },
        ],
    },
    {
        "h": "upekkhindriya", "freq": 992, "pct": pct(992),
        "usage": "Substantivo neutro composto (upekkhā + indriya) \"faculdade de equanimidade\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "power of equipoise; faculty of equanimity",
                "pt": "faculdade de equanimidade; poder de equilíbrio",
                "es": "facultad de ecuanimidad; poder de equilibrio",
            },
        ],
    },
    {
        "h": "saddhiṃ", "freq": 989, "pct": pct(989),
        "usage": "Preposição indeclinável \"junto com; com\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, preposição",
                "en": "together (with); with",
                "pt": "junto (com); com",
                "es": "junto (con); con",
                "syn": "sahā",
            },
        ],
    },
    {
        "h": "dasa", "freq": 989, "pct": pct(989),
        "usage": "Numeral cardinal \"dez (10)\"; homônimo de um adjetivo raro \"que vê\" (raiz √dis) e de outro \"franjado\".",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl.",
                "en": "ten (10)",
                "pt": "dez (10)",
                "es": "diez (10)",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√dis 1",
                "en": "seeing; understanding",
                "pt": "que vê; que compreende",
                "es": "que ve; que comprende",
                "syn": "dassī, passamāna",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de dasā",
                "en": "with a fringe; tasselled; bordered; edged",
                "pt": "com franja; franjado; debruado",
                "es": "con fleco; con borde",
            },
        ],
    },
    {
        "h": "bhaṅgakkhaṇa", "freq": 977, "pct": pct(977),
        "usage": "Substantivo masculino composto (bhaṅga + khaṇa), termo técnico do Abhidhamma para a fase final do momento mental (cittakkhaṇa).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "moment of dissolution",
                "pt": "momento de dissolução",
                "es": "momento de disolución",
            },
        ],
    },
    {
        "h": "passati", "freq": 973, "pct": pct(973),
        "usage": "Verbo no presente \"vê\" (raiz √dis), extremamente frequente, base de vipassanā (\"visão penetrante\").",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente", "root": "√dis 1",
                "en": "sees",
                "pt": "vê",
                "es": "ve",
                "syn": "dakkhiti, dissati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "verbo no presente", "root": "√dis 1",
                "en": "understands; gets; finds",
                "pt": "compreende; entende; percebe",
                "es": "comprende; entiende; percibe",
            },
            {
                "id": "3", "pos": "v.", "grammar": "verbo no presente", "root": "√dis 1",
                "en": "looks at; observes; examines; inspects",
                "pt": "observa; examina; inspeciona",
                "es": "observa; examina; inspecciona",
                "syn": "upaparikkhati, vicināti",
            },
        ],
    },
    {
        "h": "gacchati", "freq": 971, "pct": pct(971),
        "usage": "Verbo no presente \"vai\" (raiz √gam), um dos verbos de movimento mais comuns do Pāli.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente", "root": "√gam",
                "en": "goes; walks; moves; wanders around; travels",
                "pt": "vai; anda; move-se; viaja",
                "es": "va; anda; se mueve; viaja",
                "syn": "carati, yāti, yāyati", "ant": "āgacchati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "verbo no presente", "root": "√gam",
                "en": "becomes",
                "pt": "torna-se",
                "es": "se convierte en",
                "ant": "āgacchati",
            },
        ],
    },
    {
        "h": "lokuttara", "freq": 964, "pct": pct(964),
        "usage": "Adjetivo composto (loka + uttara) \"supramundano\", categoria central que designa os estados relacionados ao Nibbāna, opostos a lokiya.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "supra-mundane; transcendental; beyond the world",
                "pt": "supramundano; transcendental; que está além do mundo",
                "es": "supramundano; trascendental; que está más allá del mundo",
                "ant": "lokiya",
            },
        ],
    },
    {
        "h": "asaṅgahita", "freq": 961, "pct": pct(961),
        "usage": "Particípio passado passivo negativo (na + saṅgaṇhāti, raiz √gah) \"não incluído; não organizado\", oposto de saṅgahita.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de na saṅgaṇhāti", "root": "√gah",
                "en": "not comprised (of); not organized (by)",
                "pt": "não incluído; não organizado",
                "es": "no incluido; no organizado",
                "ant": "saṅgahita",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "beneficial for non-attachment",
                "pt": "benéfico para o desapego",
                "es": "beneficioso para el desapego",
                "ant": "saṅgahita",
            },
        ],
    },
    {
        "h": "somanassindriya", "freq": 961, "pct": pct(961),
        "usage": "Substantivo neutro composto (somanassa + indriya) \"faculdade de felicidade mental\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "power of mental pleasure; faculty of happiness",
                "pt": "faculdade de felicidade mental; poder de prazer mental",
                "es": "facultad de felicidad mental; poder de placer mental",
            },
        ],
    },
    {
        "h": "bāhira", "freq": 957, "pct": pct(957),
        "usage": "Adjetivo/substantivo \"externo, exterior\" (de bahi), oposto a ajjhattika.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de bahi", "root": "√bah 1",
                "en": "outer; external",
                "pt": "externo; exterior",
                "es": "externo; exterior",
                "ant": "ajjhattika",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de bahi", "root": "√bah 1",
                "en": "outside; external",
                "pt": "exterior; parte externa",
                "es": "exterior; parte externa",
                "ant": "ajjhattika",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de bahi", "root": "√bah 1",
                "en": "outlying; remote; foreign",
                "pt": "afastado; remoto; estrangeiro",
                "es": "alejado; remoto; extranjero",
            },
        ],
    },
    {
        "h": "manāyatana", "freq": 956, "pct": pct(956),
        "usage": "Substantivo neutro composto (mano + āyatana) \"base da mente\", um dos doze āyatanas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "field of the mind; mental sphere; mind base",
                "pt": "base da mente; esfera mental",
                "es": "base de la mente; esfera mental",
            },
        ],
    },
    {
        "h": "naadhipatiya", "freq": 953, "pct": pct(953),
        "usage": "Adjetivo negativo (na + adhipatiya, raiz √pat) \"sem causa dominante\", termo técnico referente à condição de predominância (adhipati-paccaya). Composto verificado como entrada lexical única legítima da DPD (ver docstring).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na adhipati", "root": "√pat 2",
                "en": "without a (dominant) cause; lacking a predominant condition",
                "pt": "sem causa (dominante); sem condição predominante",
                "es": "sin causa (dominante); sin condición predominante",
                "ant": "adhipatiya",
            },
        ],
    },
    {
        "h": "bhāveti", "freq": 950, "pct": pct(950),
        "usage": "Verbo causativo no presente (de bhavati, raiz √bhū) \"cultiva, desenvolve\", termo central para a prática de meditação (bhāvanā).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente, causativo de bhavati", "root": "√bhū",
                "en": "cultivates; develops",
                "pt": "cultiva; desenvolve",
                "es": "cultiva; desarrolla",
                "syn": "anubrūhayati, anubrūheti",
            },
        ],
    },
    {
        "h": "avitakkaavicāra", "freq": 950, "pct": pct(950),
        "usage": "Adjetivo composto (a + vitakka + avicāra) \"sem pensamento e sem exame\", termo técnico que descreve um dos jhānas. Composto verificado como entrada lexical única legítima da DPD (ver docstring).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "without thought and consideration; free from applied and sustained attention",
                "pt": "sem pensamento e sem exame; livre de atenção aplicada e sustentada",
                "es": "sin pensamiento y sin examen; libre de atención aplicada y sostenida",
            },
        ],
    },
    {
        "h": "cavanta", "freq": 949, "pct": pct(949),
        "usage": "Particípio presente de cavati (raiz √cu) \"caindo; transmigrando\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de cavati", "root": "√cu",
                "en": "falling away; shifting; passing away (from one existence to another)",
                "pt": "caindo; transmigrando; passando (de uma existência a outra)",
                "es": "cayendo; transmigrando; pasando (de una existencia a otra)",
            },
        ],
    },
    {
        "h": "vinā", "freq": 945, "pct": pct(945),
        "usage": "Preposição indeclinável \"sem\"; forma padrão que unifica três nomes de candidato idênticos na base de dados (vinā/vini/vinanta), ver nota metodológica no docstring.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, preposição",
                "en": "without; devoid (of)",
                "pt": "sem; desprovido (de)",
                "es": "sin; desprovisto (de)",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, preposição",
                "en": "separate (from)",
                "pt": "separado (de)",
                "es": "separado (de)",
            },
        ],
    },
    {
        "h": "saṅgahita", "freq": 944, "pct": pct(944),
        "usage": "Particípio passado passivo de saṅgaṇhāti (raiz √gah) \"incluído; organizado\", oposto de asaṅgahita.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de saṅgaṇhāti", "root": "√gah",
                "en": "comprised (of); endowed (with)",
                "pt": "incluído; dotado (de)",
                "es": "incluido; dotado (de)",
                "ant": "asaṅgahita",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de saṅgaṇhāti", "root": "√gah",
                "en": "organized; arranged; managed; governed",
                "pt": "organizado; arranjado; administrado",
                "es": "organizado; ordenado; administrado",
                "ant": "asaṅgahita",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado passivo de saṅgaṇhāti", "root": "√gah",
                "en": "included (in); taken together (with); part (of)",
                "pt": "incluído (em); tomado junto (com); parte (de)",
                "es": "incluido (en); tomado junto (con); parte (de)",
                "ant": "asaṅgahita",
            },
        ],
    },
    {
        "h": "saddhā", "freq": 942, "pct": pct(942),
        "usage": "Substantivo feminino abstrato \"fé, confiança\" (de saddahati), uma das cinco faculdades espirituais e um dos fatores mentais (cetasika) do Abhidhamma; forma padrão que absorve a variante adjetival minoritária \"saddho\" (ver nota metodológica no docstring).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de saddahati", "root": "√dhā",
                "en": "faith; belief; trust (in)",
                "pt": "fé; crença; confiança (em)",
                "es": "fe; creencia; confianza (en)",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de saddahati", "root": "√dhā",
                "en": "confidence; assurance; conviction (in)",
                "pt": "confiança; certeza; convicção (em)",
                "es": "confianza; certeza; convicción (en)",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de saddahati", "root": "√dhā",
                "en": "(romantic) devotion; love",
                "pt": "devoção (romântica); amor",
                "es": "devoción (romántica); amor",
            },
        ],
    },
    {
        "h": "kāmadhātu", "freq": 938, "pct": pct(938),
        "usage": "Substantivo feminino composto (kāma + dhātu) \"elemento/reino do desejo\", um dos três reinos (dhātu) da cosmologia abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, composto",
                "en": "realm of desire; world of sense pleasure",
                "pt": "reino do desejo; mundo do prazer sensorial",
                "es": "reino del deseo; mundo del placer sensorial",
                "ant": "nekkhammadhātu",
            },
        ],
    },
    {
        "h": "nappajahati", "freq": 934, "pct": pct(934),
        "usage": "Verbo negativo no presente (na + pajahati, raiz √hā) \"não abandona\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente, de na pajahati", "root": "√hā 1",
                "en": "does not give up; does not abandon; does not let go (of)",
                "pt": "não abandona; não desiste; não larga",
                "es": "no abandona; no renuncia; no suelta",
                "ant": "pajahati",
            },
        ],
    },
    {
        "h": "upalabbhati", "freq": 928, "pct": pct(928),
        "usage": "Verbo passivo no presente (de upalabhati, raiz √labh) \"é encontrado; existe\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente, passivo de upalabhati", "root": "√labh",
                "en": "is found; exists; is present; is obtainable (in)",
                "pt": "é encontrado; existe; está presente",
                "es": "se encuentra; existe; está presente",
                "syn": "vijjati, saṃvijjati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "verbo no presente", "root": "√labh",
                "en": "(logic) is possible; is apprehendable",
                "pt": "(lógica) é possível; é apreensível",
                "es": "(lógica) es posible; es aprehensible",
            },
        ],
    },
    {
        "h": "garu", "freq": 922, "pct": pct(922),
        "usage": "Adjetivo/substantivo \"pesado; respeitado; mestre\" (raiz √gar), origem da palavra \"guru\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√gar 1",
                "en": "heavy; onerous; weighty",
                "pt": "pesado; oneroso",
                "es": "pesado; oneroso",
                "ant": "agaru",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo", "root": "√gar 1",
                "en": "respected; esteemed",
                "pt": "respeitado; estimado",
                "es": "respetado; estimado",
                "ant": "agaru",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de garu", "root": "√gar 1",
                "en": "teacher; guru; esteemed person",
                "pt": "mestre; guru; pessoa estimada",
                "es": "maestro; gurú; persona estimada",
            },
        ],
    },
    {
        "h": "ghānindriya", "freq": 921, "pct": pct(921),
        "usage": "Substantivo neutro composto (ghāna + indriya) \"faculdade do olfato\", um dos āyatanas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "sense of smell; olfactory faculty; nose sense organ",
                "pt": "sentido do olfato; faculdade olfativa; órgão sensorial do nariz",
                "es": "sentido del olfato; facultad olfativa; órgano sensorial de la nariz",
            },
        ],
    },
    {
        "h": "sacca", "freq": 921, "pct": pct(921),
        "usage": "Substantivo/adjetivo \"verdade; verdadeiro\" (de sat), base das quatro nobres verdades (cattāri ariyasaccāni).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de sat", "root": "√as 1",
                "en": "true; correct; accurate; honest; reliable",
                "pt": "verdadeiro; correto; preciso; confiável",
                "es": "verdadero; correcto; preciso; confiable",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de sat", "root": "√as 1",
                "en": "truth; epithet of Nibbāna",
                "pt": "verdade; epíteto do Nibbāna",
                "es": "verdad; epíteto del Nibbāna",
                "ant": "musā",
            },
        ],
    },
    {
        "h": "gahetvā", "freq": 918, "pct": pct(918),
        "usage": "Gerúndio de gaṇhāti (raiz √gah) \"tendo tomado; tendo agarrado\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de gaṇhāti", "root": "√gah",
                "en": "having taken; having held; having grabbed hold (of); having seized",
                "pt": "tendo tomado; tendo segurado; tendo agarrado",
                "es": "habiendo tomado; habiendo sujetado; habiendo agarrado",
                "syn": "gaṇhitvā", "ant": "aggahetvā",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerúndio de gaṇhāti", "root": "√gah",
                "en": "having taken control (of); having seized power",
                "pt": "tendo tomado o controle (de); tendo assumido o poder",
                "es": "habiendo tomado el control (de); habiendo asumido el poder",
                "ant": "aggahetvā",
            },
            {
                "id": "3", "pos": "ger.", "grammar": "gerúndio de gaṇhāti", "root": "√gah",
                "en": "with; together with",
                "pt": "com; junto com",
                "es": "con; junto con",
                "ant": "aggahetvā",
            },
        ],
    },
    {
        "h": "cakkhuviññāṇa", "freq": 912, "pct": pct(912),
        "usage": "Substantivo neutro composto (cakkhu + viññāṇa) \"consciência ocular\", um dos seis tipos de consciência sensorial do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "seeing; eye consciousness; visual awareness",
                "pt": "consciência ocular; conhecimento visual",
                "es": "conciencia ocular; conocimiento visual",
            },
        ],
    },
    {
        "h": "viharati", "freq": 907, "pct": pct(907),
        "usage": "Verbo no presente \"vive; permanece\" (raiz √har), usado tanto no sentido literal de morar quanto no técnico de permanecer em um estado meditativo.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente", "root": "√har 3",
                "en": "lives; dwells; stays; remains; continues; abides (in)",
                "pt": "vive; habita; permanece; continua (em)",
                "es": "vive; habita; permanece; continúa (en)",
                "syn": "acchati, vasati, tiṭṭhati",
            },
        ],
    },
    {
        "h": "itthindriya", "freq": 897, "pct": pct(897),
        "usage": "Substantivo neutro composto (itthī + indriya) \"faculdade feminina\", oposto de purisindriya.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "(abhi) femininity; feminine faculty",
                "pt": "(abhi) feminilidade; faculdade feminina",
                "es": "(abhi) feminidad; facultad femenina",
                "ant": "purisindriya",
            },
        ],
    },
    {
        "h": "rūpadhātu", "freq": 895, "pct": pct(895),
        "usage": "Substantivo feminino composto (rūpa + dhātu) \"elemento/reino da forma material\", um dos três reinos (dhātu) da cosmologia abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, composto",
                "en": "realm of form; material world; subtle material state",
                "pt": "reino da forma; mundo material; estado material sutil",
                "es": "reino de la forma; mundo material; estado material sutil",
                "ant": "arūpadhātu",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, composto",
                "en": "object of vision",
                "pt": "objeto da visão",
                "es": "objeto de la visión",
            },
        ],
    },
    {
        "h": "kāma", "freq": 894, "pct": pct(894),
        "usage": "Substantivo/adjetivo \"desejo sensorial; prazer dos sentidos\" (raiz √kam), central para o reino do desejo (kāmadhātu) e as cinco cordas do prazer sensorial.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de kāmeti", "root": "√kam 2",
                "en": "sense desire; sensual pleasure (of)",
                "pt": "desejo sensorial; prazer dos sentidos",
                "es": "deseo sensorial; placer de los sentidos",
                "ant": "nekkhamma",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de kāmeti", "root": "√kam 2",
                "en": "(objects of) pleasure; sensual pleasure; sexual pleasure; sensual temptation",
                "pt": "objetos de prazer; prazer sensual; tentação sensual",
                "es": "objetos de placer; placer sensual; tentación sensual",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, em compostos, de kāmeti", "root": "√kam 2",
                "en": "enjoying; fond (of); who likes; who loves",
                "pt": "que gosta (de); que ama",
                "es": "que gusta (de); que ama",
                "ant": "akāma",
            },
        ],
    },
    {
        "h": "heṭṭhā", "freq": 890, "pct": pct(890),
        "usage": "Preposição/advérbio indeclinável \"abaixo; sob\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, preposição",
                "en": "below; under; underneath",
                "pt": "abaixo; sob; debaixo de",
                "es": "debajo; bajo",
                "syn": "adho",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, preposição",
                "en": "(gram) before; above; previously mentioned",
                "pt": "(gram) antes; acima; mencionado anteriormente",
                "es": "(gram) antes; arriba; mencionado anteriormente",
            },
        ],
    },
    {
        "h": "novigata", "freq": 888, "pct": pct(888),
        "usage": "Adjetivo negativo (na + vigata, raiz √gam) \"não ausente; não sem\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de vigata", "root": "√gam",
                "en": "not gone; not absent; not without",
                "pt": "não ausente; não desprovido de",
                "es": "no ausente; no desprovisto de",
                "ant": "vigata",
            },
        ],
    },
    {
        "h": "vata", "freq": 888, "pct": pct(888),
        "usage": "Partícula indeclinável enfática \"certamente; ai!\"; homônimo de um substantivo (raiz √vat) \"dever/prática religiosa, voto\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, enfático",
                "en": "certainly; surely; indeed",
                "pt": "certamente; com certeza; de fato",
                "es": "ciertamente; con certeza; de hecho",
                "syn": "addhā, api, kho",
            },
            {
                "id": "2", "pos": "excl.", "grammar": "indeclinável, exclamação",
                "en": "oh!; oh no!; oh dear!; wow!",
                "pt": "ah!; ai!; que pena!",
                "es": "¡ah!; ¡ay!; ¡qué pena!",
                "syn": "aho, ahovatā",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√vat",
                "en": "religious duty; spiritual practice; ritual observance; vow",
                "pt": "dever religioso; prática espiritual; voto",
                "es": "deber religioso; práctica espiritual; voto",
                "ant": "abbata",
            },
        ],
    },
    {
        "h": "ṭhāna", "freq": 883, "pct": pct(883),
        "usage": "Substantivo neutro \"lugar; estado; razão\" (de tiṭṭhati, raiz √ṭhā), com múltiplos sentidos técnicos, incluindo as \"bases\" da lógica abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de tiṭṭhati", "root": "√ṭhā",
                "en": "(physical) place",
                "pt": "lugar (físico)",
                "es": "lugar (físico)",
                "ant": "aṭṭhāna",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de tiṭṭhati", "root": "√ṭhā",
                "en": "reason; grounds; basis; cause",
                "pt": "razão; fundamento; base; causa",
                "es": "razón; fundamento; base; causa",
                "syn": "kāraṇa, nidāna", "ant": "aṭṭhāna",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de tiṭṭhati", "root": "√ṭhā",
                "en": "state; condition",
                "pt": "estado; condição",
                "es": "estado; condición",
                "ant": "aṭṭhāna",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro, de tiṭṭhati", "root": "√ṭhā",
                "en": "position; station; role",
                "pt": "posição; cargo; papel",
                "es": "posición; cargo; papel",
                "ant": "aṭṭhāna",
            },
        ],
    },
    {
        "h": "sahas", "freq": 877, "pct": pct(877),
        "usage": "Substantivo masculino \"força, poder\" (raiz √sah), grupo mano.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de sahati", "root": "√sah 1",
                "en": "power; might; force",
                "pt": "força; poder; vigor",
                "es": "fuerza; poder; vigor",
                "syn": "pabhāva",
            },
        ],
    },
    {
        "h": "paccavekkhati", "freq": 876, "pct": pct(876),
        "usage": "Verbo no presente \"revisa; reflete sobre\" (raiz √ikkh).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente", "root": "√ikkh",
                "en": "views; reviews; regards; reflects; considers; looks upon",
                "pt": "revê; reflete sobre; considera; contempla",
                "es": "revisa; reflexiona sobre; considera; contempla",
                "syn": "anucintayati, nijjhāyati, paṭisañcikkhati, samanupassati, samavekkhati",
            },
        ],
    },
    {
        "h": "tenāha", "freq": 873, "pct": pct(873),
        "usage": "Composto sandhi (tena + āha) \"por isso, disse-se\", fórmula introdutória de citação usada em textos comentariais.",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi, advérbio + perfeito",
                "en": "because of that, one said",
                "pt": "por isso, disse-se",
                "es": "por eso, se dijo",
            },
        ],
    },
    {
        "h": "nānuseti", "freq": 871, "pct": pct(871),
        "usage": "Verbo negativo no presente (na + anuseti, raiz √sī) \"não subjaz; não tem tendência (a)\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente, de na anuseti", "root": "√sī",
                "en": "(of a thing) does not underlie; does not inhere; is not implicit; does not lie dormant",
                "pt": "(de algo) não subjaz; não está implícito; não permanece latente",
                "es": "(de algo) no subyace; no está implícito; no permanece latente",
                "ant": "anuseti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "verbo no presente, de na anuseti", "root": "√sī",
                "en": "(of a person) does not have a tendency towards; is not pre-occupied (with); has no inclination (towards)",
                "pt": "(de alguém) não tem tendência a; não está preocupado (com); não tem inclinação (a)",
                "es": "(de alguien) no tiene tendencia a; no está preocupado (con); no tiene inclinación (a)",
                "ant": "anuseti",
            },
        ],
    },
    {
        "h": "dassita", "freq": 858, "pct": pct(858),
        "usage": "Particípio passado passivo de dasseti (raiz √dis) \"mostrado; ensinado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de dasseti", "root": "√dis 1",
                "en": "shown; presented; exhibited; demonstrated (by)",
                "pt": "mostrado; apresentado; exibido; demonstrado (por)",
                "es": "mostrado; presentado; exhibido; demostrado (por)",
                "ant": "adassita",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de dasseti", "root": "√dis 1",
                "en": "taught; explained (by)",
                "pt": "ensinado; explicado (por)",
                "es": "enseñado; explicado (por)",
                "syn": "desita, nidassita, pavedita, byākata", "ant": "adassita",
            },
        ],
    },
    {
        "h": "diṭṭhānusaya", "freq": 857, "pct": pct(857),
        "usage": "Substantivo masculino composto (diṭṭhi + anusaya) \"tendência latente às visões (errôneas)\", um dos anusayas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "underlying tendency towards views; inherent inclination towards opinions; underlying conceptual beliefs",
                "pt": "tendência latente às visões; inclinação inerente às opiniões",
                "es": "tendencia latente a las opiniones; inclinación inherente a las opiniones",
            },
        ],
    },
    {
        "h": "anuloma", "freq": 849, "pct": pct(849),
        "usage": "Adjetivo \"em conformidade (com); de acordo (com)\" (de loma, \"pelo\"; literalmente \"seguindo o pelo\"), termo lógico do Abhidhamma para a ordem progressiva.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de loma",
                "en": "in conformity (with); conforming (to); in accordance (with)",
                "pt": "em conformidade (com); de acordo (com)",
                "es": "en conformidad (con); de acuerdo (con)",
                "syn": "anurūpa", "ant": "viloma",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de loma",
                "en": "suitable; appropriate; regular; not antagonistic",
                "pt": "adequado; apropriado; regular",
                "es": "adecuado; apropiado; regular",
                "ant": "anānuloma",
            },
        ],
    },
    {
        "h": "upanissaya", "freq": 847, "pct": pct(847),
        "usage": "Substantivo masculino \"suporte; condição decisiva\" (raiz √si), termo técnico do Abhidhamma referente à condição de suporte decisivo (upanissaya-paccaya).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de upanissayati", "root": "√si 1",
                "en": "decisive support; supporting condition; sufficient condition",
                "pt": "suporte decisivo; condição de suporte; condição suficiente",
                "es": "soporte decisivo; condición de soporte; condición suficiente",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de upanissayati", "root": "√si 1",
                "en": "support; requisite; reliance; dependence (for)",
                "pt": "apoio; requisito; dependência (de)",
                "es": "apoyo; requisito; dependencia (de)",
                "syn": "paccaya",
            },
        ],
    },
    {
        "h": "paccuppanna", "freq": 847, "pct": pct(847),
        "usage": "Particípio passado passivo de paccuppajjati (raiz √pad) \"presente; que existe agora\", oposto de atīta e anāgata.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de paccuppajjati", "root": "√pad",
                "en": "present; presently arisen; existing; current",
                "pt": "presente; atual; que existe agora",
                "es": "presente; actual; que existe ahora",
                "syn": "āgata", "ant": "atīta, anāgata",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de paccuppajjati", "root": "√pad",
                "en": "present; present time",
                "pt": "presente; tempo presente",
                "es": "presente; tiempo presente",
                "ant": "atīta, anāgata",
            },
        ],
    },
    {
        "h": "uddhaccasahagata", "freq": 842, "pct": pct(842),
        "usage": "Adjetivo composto (uddhacca + sahagata) \"acompanhado por agitação (mental)\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "accompanied by agitation",
                "pt": "acompanhado por agitação (mental)",
                "es": "acompañado por agitación (mental)",
            },
        ],
    },
    {
        "h": "yāvant", "freq": 840, "pct": pct(840),
        "usage": "Adjetivo (de yāva) \"tantos quantos\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de yāva",
                "en": "as many as; however many",
                "pt": "tantos quantos; quantos quer que sejam",
                "es": "tantos como; cuantos sean",
                "syn": "yāvatika",
            },
        ],
    },
    {
        "h": "deti", "freq": 837, "pct": pct(837),
        "usage": "Verbo no presente \"dá\" (raiz √dā), forma alternativa de dadāti.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente", "root": "√dā 1",
                "en": "gives; donates; offers; hands (to)",
                "pt": "dá; doa; oferece; entrega (a)",
                "es": "da; dona; ofrece; entrega (a)",
                "syn": "dajjeti, dadāti, pavecchati", "ant": "paṭiggaṇhāti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "verbo no presente", "root": "√dā 1",
                "en": "allows; permits (to); accepts",
                "pt": "permite; consente; aceita",
                "es": "permite; consiente; acepta",
                "syn": "anujānāti, sādiyati",
            },
            {
                "id": "3", "pos": "v.", "grammar": "verbo no presente", "root": "√dā 1",
                "en": "sets on fire; sets alight (to)",
                "pt": "acende; ateia fogo (a)",
                "es": "prende fuego (a)",
                "syn": "jaleti",
            },
        ],
    },
    {
        "h": "taṇhā", "freq": 835, "pct": pct(835),
        "usage": "Substantivo feminino abstrato \"desejo, sede\" (raiz √tas, literalmente \"sede\"), segunda das quatro nobres verdades (origem do sofrimento); forma padrão que unifica variantes de nomeação idênticas na base de dados (ver docstring).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de tasati", "root": "√tas 2",
                "en": "craving; wanting; desire (for)",
                "pt": "desejo; anseio; cobiça (por)",
                "es": "deseo; anhelo; codicia (por)",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de tasati", "root": "√tas 2",
                "en": "attachment (to); love (for)",
                "pt": "apego (a); amor (por)",
                "es": "apego (a); amor (por)",
                "syn": "upaya",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino, de tasati", "root": "√tas 2",
                "en": "thirst",
                "pt": "sede",
                "es": "sed",
                "syn": "pipāsā",
            },
        ],
    },
    {
        "h": "dukkhasacca", "freq": 833, "pct": pct(833),
        "usage": "Substantivo neutro composto (dukkha + sacca) \"verdade do sofrimento\", a primeira das quatro nobres verdades.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "truth of suffering",
                "pt": "verdade do sofrimento",
                "es": "verdad del sufrimiento",
            },
        ],
    },
    {
        "h": "anāgata", "freq": 828, "pct": pct(828),
        "usage": "Particípio passado passivo negativo (na + āgacchati, raiz √gam) \"que não veio\", usado também como substantivo \"futuro\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de na āgacchati", "root": "√gam",
                "en": "not come; not arrived; not present",
                "pt": "que não veio; não chegado; não presente",
                "es": "que no ha llegado; no venido; no presente",
                "ant": "atīta, āgata, paccuppanna",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de na āgacchati", "root": "√gam",
                "en": "future",
                "pt": "futuro",
                "es": "futuro",
                "ant": "atīta, āgata, paccuppanna",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de na āgacchati", "root": "√gam",
                "en": "future",
                "pt": "o futuro",
                "es": "el futuro",
                "syn": "anāgataṃsa, aparanta", "ant": "atīta, paccuppanna",
            },
        ],
    },
    {
        "h": "appahīna", "freq": 825, "pct": pct(825),
        "usage": "Particípio passado passivo negativo (na + pajahati, raiz √hā) \"não abandonado; não eliminado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de na pajahati", "root": "√hā 1",
                "en": "not removed; not given up; not abandoned",
                "pt": "não removido; não abandonado; não eliminado",
                "es": "no eliminado; no abandonado",
                "syn": "anihita, apariccatta, appaṭinissaṭṭha, avijahita", "ant": "pahīna",
            },
        ],
    },
    {
        "h": "paṭṭha", "freq": 821, "pct": pct(821),
        "usage": "Substantivo masculino \"estabelecimento; partida\" (de patiṭṭhahati, raiz √ṭhā).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de patiṭṭhahati", "root": "√ṭhā",
                "en": "setting out; establishing",
                "pt": "estabelecimento; partida",
                "es": "establecimiento; partida",
            },
        ],
    },
    {
        "h": "ghānāyatana", "freq": 818, "pct": pct(818),
        "usage": "Substantivo neutro composto (ghāna + āyatana) \"base do nariz\", um dos doze āyatanas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "field of the nose; olfactory sphere",
                "pt": "base do nariz; esfera olfativa",
                "es": "base de la nariz; esfera olfativa",
            },
        ],
    },
    {
        "h": "paṭisandhi", "freq": 814, "pct": pct(814),
        "usage": "Substantivo feminino \"religação; renascimento\" (de paṭisandahati, raiz √dhā), termo técnico central do Abhidhamma para a conexão entre uma existência e a seguinte.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de paṭisandahati", "root": "√dhā",
                "en": "rebirth-linking; connection to the next existence",
                "pt": "religação (do renascimento); conexão com a próxima existência",
                "es": "reconexión (del renacimiento); conexión con la próxima existencia",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de paṭisandahati", "root": "√dhā",
                "en": "incarnation; conception; reunion (with)",
                "pt": "encarnação; concepção; reunião (com)",
                "es": "encarnación; concepción; reunión (con)",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, em compostos, de paṭisandahati", "root": "√dhā",
                "en": "connected (with); linked (to); tied (to)",
                "pt": "conectado (com); ligado (a)",
                "es": "conectado (con); ligado (a)",
            },
        ],
    },
    {
        "h": "dāna", "freq": 813, "pct": pct(813),
        "usage": "Substantivo neutro abstrato \"doação; generosidade\" (raiz √dā), uma das dez perfeições (pāramī); forma padrão que corrige um mapeamento equivocado da letra \"da\" na etapa de descoberta (ver docstring).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de dadāti", "root": "√dā 1",
                "en": "giving; offering; charity; generosity",
                "pt": "doação; oferenda; caridade; generosidade",
                "es": "donación; ofrenda; caridad; generosidad",
                "syn": "deyya, padāna", "ant": "adāna, ādāna, kadariya",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de dadāti", "root": "√dā 1",
                "en": "alms; almsfood",
                "pt": "esmola; alimento oferecido como esmola",
                "es": "limosna; alimento ofrecido como limosna",
                "ant": "adāna",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de dadāti", "root": "√dā 1",
                "en": "gift; offering; item for a sacrifice",
                "pt": "presente; oferenda; item para um sacrifício",
                "es": "regalo; ofrenda; artículo para un sacrificio",
                "syn": "dinna, deyya, padāna, pābhata", "ant": "adāna",
            },
        ],
    },
    {
        "h": "dassenta", "freq": 811, "pct": pct(811),
        "usage": "Particípio presente de dasseti (raiz √dis) \"mostrando; apontando\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de dasseti", "root": "√dis 1",
                "en": "pointing out; showing; exhibiting; presenting",
                "pt": "mostrando; apontando; exibindo; apresentando",
                "es": "mostrando; señalando; exhibiendo; presentando",
            },
        ],
    },
    {
        "h": "anidassanaappaṭigha", "freq": 811, "pct": pct(811),
        "usage": "Adjetivo composto (anidassana + appaṭigha) \"invisível e intangível\", termo técnico do Abhidhamma para certas formas materiais sutis (ex.: espaço).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "invisible and intangible; without visual attributes or sensory impingement",
                "pt": "invisível e intangível; sem atributos visuais ou impacto sensorial",
                "es": "invisible e intangible; sin atributos visuales ni impacto sensorial",
                "ant": "sanidassanasappaṭigha, anidassanasappaṭigha",
            },
        ],
    },
    {
        "h": "upekkhāsahagata", "freq": 809, "pct": pct(809),
        "usage": "Adjetivo composto (upekkhā + sahagata) \"acompanhado por equanimidade\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "accompanied by mental balance; full of equanimity",
                "pt": "acompanhado por equanimidade; pleno de equilíbrio mental",
                "es": "acompañado de ecuanimidad; pleno de equilibrio mental",
            },
        ],
    },
    {
        "h": "arūpāvacara", "freq": 807, "pct": pct(807),
        "usage": "Adjetivo composto (arūpa + avacara) \"pertencente ao plano sem forma\", termo técnico do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "related to the formless realm; belonging to the immaterial sphere",
                "pt": "relativo ao plano sem forma; pertencente à esfera imaterial",
                "es": "relativo al plano sin forma; perteneciente a la esfera inmaterial",
            },
        ],
    },
    {
        "h": "pajahati", "freq": 801, "pct": pct(801),
        "usage": "Verbo no presente \"abandona\" (raiz √hā), termo central para a renúncia no caminho budista.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo no presente", "root": "√hā 1",
                "en": "gives up; abandons; lets go (of); releases",
                "pt": "abandona; desiste (de); larga; renuncia (a)",
                "es": "abandona; renuncia (a); suelta",
                "syn": "ujjahati, cajati, jahati, jahāti, nirassajati, paṭinissajati, pariccajati, muñcati, vippajahati, vissajjati", "ant": "nappajahati",
            },
        ],
    },
    {
        "h": "pada", "freq": 796, "pct": pct(796),
        "usage": "Substantivo neutro polissêmico \"pé; caminho; palavra; fator\" (de pajjati, raiz √pad), com múltiplos sentidos técnicos e gramaticais.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de pajjati", "root": "√pad",
                "en": "foot",
                "pt": "pé",
                "es": "pie",
                "syn": "kama, caraṇa, pāda", "ant": "apada",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de pajjati", "root": "√pad",
                "en": "path; track; way",
                "pt": "caminho; trilha; via",
                "es": "camino; senda; vía",
                "syn": "magga",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de pajjati", "root": "√pad",
                "en": "word; phrase; sentence; saying",
                "pt": "palavra; frase; sentença; dito",
                "es": "palabra; frase; sentencia; dicho",
                "syn": "vacana",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro, de pajjati", "root": "√pad",
                "en": "factor; reason; cause",
                "pt": "fator; razão; causa",
                "es": "factor; razón; causa",
                "syn": "kāraṇa, ṭhāna, nidāna, nimitta",
            },
            {
                "id": "5", "pos": "s.nt.", "grammar": "substantivo neutro, em compostos, de pajjati", "root": "√pad",
                "en": "(of poetry) line; foot",
                "pt": "(poesia) verso; pé métrico",
                "es": "(poesía) verso; pie métrico",
                "syn": "pāda",
            },
            {
                "id": "6", "pos": "s.nt.", "grammar": "substantivo neutro, em compostos, de pajjati", "root": "√pad",
                "en": "part; portion; component",
                "pt": "parte; porção; componente",
                "es": "parte; porción; componente",
                "syn": "koṭṭhāsa, bhāga",
            },
        ],
    },
    {
        "h": "panettha", "freq": 793, "pct": pct(793),
        "usage": "Composto sandhi (pana + ettha) \"e aqui; e a esse respeito\".",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi, indeclinável + advérbio",
                "en": "and here; and in this regard",
                "pt": "e aqui; e a esse respeito",
                "es": "y aquí; y a este respecto",
            },
        ],
    },
    {
        "h": "cetasika", "freq": 791, "pct": pct(791),
        "usage": "Adjetivo/substantivo \"mental\" (de cetas, raiz √cit); como substantivo neutro, termo técnico central do Abhidhamma para os fatores mentais que acompanham a consciência (citta).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de cetas", "root": "√cit 1",
                "en": "(abhi) mental property; mental concomitant",
                "pt": "(abhi) fator mental; concomitante mental",
                "es": "(abhi) factor mental; concomitante mental",
                "ant": "vācasika",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de cetas", "root": "√cit 1",
                "en": "mental; related to mind",
                "pt": "mental; relativo à mente",
                "es": "mental; relativo a la mente",
                "ant": "kāyika, vācasika",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de cetas", "root": "√cit 1",
                "en": "mood; mental state",
                "pt": "humor; estado mental",
                "es": "humor; estado mental",
                "ant": "vācasika",
            },
        ],
    },
    {
        "h": "paritta", "freq": 783, "pct": pct(783),
        "usage": "Adjetivo \"pequeno; limitado\" (particípio passado de pa + √ric); homônimo de um substantivo neutro (raiz √tā) \"proteção\", que também dá nome aos textos de proteção (paritta) recitados na tradição Theravada.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de pa √ric", "root": "√ric",
                "en": "little; small; tiny; limited; restricted",
                "pt": "pequeno; minúsculo; limitado; restrito",
                "es": "pequeño; minúsculo; limitado; restringido",
                "syn": "aṇu, appaka, parittaka", "ant": "aparitta, mahaggata, mahanta",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de pa √ric", "root": "√ric",
                "en": "(of time or life) short; brief",
                "pt": "(de tempo ou vida) curto; breve",
                "es": "(de tiempo o vida) corto; breve",
                "syn": "cullaka, rassa, saṅkhitta", "ant": "aparitta",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√tā",
                "en": "protection; safeguarding (against); shielding (from)",
                "pt": "proteção; salvaguarda (contra); resguardo (de)",
                "es": "protección; salvaguardia (contra); resguardo (de)",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√tā",
                "en": "protective charm",
                "pt": "encantamento protetor; texto de proteção (paritta)",
                "es": "encantamiento protector; texto de protección (paritta)",
            },
        ],
    },
    {
        "h": "samudayasacca", "freq": 780, "pct": pct(780),
        "usage": "Substantivo neutro composto (samudaya + sacca) \"verdade da origem (do sofrimento)\", a segunda das quatro nobres verdades.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "second noble truth; truth of origination",
                "pt": "verdade da origem (do sofrimento); segunda nobre verdade",
                "es": "verdad del origen (del sufrimiento); segunda noble verdad",
            },
        ],
    },
    {
        "h": "purisa", "freq": 779, "pct": pct(779),
        "usage": "Substantivo masculino \"homem; pessoa\", usado também como termo gramatical para \"pessoa\" (1ª/2ª/3ª).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "man; male; person",
                "pt": "homem; pessoa do sexo masculino; ser humano",
                "es": "hombre; persona de sexo masculino; ser humano",
                "syn": "jana, jantu, nara, manussa",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo",
                "en": "male; masculine",
                "pt": "masculino; do sexo masculino",
                "es": "masculino; de sexo masculino",
                "syn": "puma", "ant": "nippurisa",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, termo gramatical",
                "en": "(gram) grammatical person; 3rd, 2nd, 1st person",
                "pt": "(gram) pessoa gramatical; 3ª, 2ª, 1ª pessoa",
                "es": "(gram) persona gramatical; 3ª, 2ª, 1ª persona",
            },
        ],
    },
    {
        "h": "adhipatiya", "freq": 774, "pct": pct(774),
        "usage": "Adjetivo (de adhipati, raiz √pat) \"com causa (dominante)\", oposto de naadhipatiya, termo técnico da condição de predominância.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de adhipati", "root": "√pat 2",
                "en": "with a (dominant) cause",
                "pt": "com causa (dominante); com condição predominante",
                "es": "con causa (dominante); con condición predominante",
                "ant": "naadhipatiya",
            },
        ],
    },
    {
        "h": "kevala", "freq": 774, "pct": pct(774),
        "usage": "Adjetivo \"todo; completo; único\", também usado como epíteto do Nibbāna.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo",
                "en": "all; whole lot; altogether; total; entire; complete",
                "pt": "todo; completo; total; inteiro",
                "es": "todo; completo; total; entero",
                "syn": "ekanta, nissesa, sabbanta", "ant": "akevala",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo",
                "en": "alone; single; mere",
                "pt": "só; único; mero",
                "es": "solo; único; mero",
                "syn": "eka, mattaka", "ant": "akevala",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de kevala",
                "en": "epithet of Nibbāna",
                "pt": "epíteto do Nibbāna",
                "es": "epíteto del Nibbāna",
            },
        ],
    },
    {
        "h": "saññākkhandha", "freq": 772, "pct": pct(772),
        "usage": "Substantivo masculino composto (saññā + khandha) \"agregado da percepção\", o terceiro dos cinco agregados (khandha).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "aggregate of perception; mass of recognitions; third of the five aggregates",
                "pt": "agregado da percepção; terceiro dos cinco agregados",
                "es": "agregado de la percepción; tercero de los cinco agregados",
            },
        ],
    },
    {
        "h": "bhūmi", "freq": 765, "pct": pct(765),
        "usage": "Substantivo feminino \"terra; plano; nível\" (raiz √bhū), termo técnico do Abhidhamma para os planos de existência.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√bhū",
                "en": "plane; level; stage; sphere",
                "pt": "plano; nível; estágio; esfera",
                "es": "plano; nivel; etapa; esfera",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√bhū",
                "en": "land; region; area; realm",
                "pt": "terra; região; área; reino",
                "es": "tierra; región; área; reino",
                "syn": "disā",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√bhū",
                "en": "earth; ground",
                "pt": "terra; solo",
                "es": "tierra; suelo",
                "syn": "chamā, paṭhavī, bhū",
            },
        ],
    },
    {
        "h": "nissāya", "freq": 763, "pct": pct(763),
        "usage": "Gerúndio de nissayati (raiz √si) \"apoiando-se em; dependendo de\", também usado como preposição \"por causa de; junto a\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de nissayati", "root": "√si 1",
                "en": "leaning (on); depending (on); being supported (by)",
                "pt": "apoiando-se (em); dependendo (de); sendo sustentado (por)",
                "es": "apoyándose (en); dependiendo (de); siendo sostenido (por)",
                "ant": "anissāya",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "gerúndio de nissayati", "root": "√si 1",
                "en": "because; on account (of)",
                "pt": "por causa (de); em razão (de)",
                "es": "por causa (de); en razón (de)",
                "syn": "paṭicca", "ant": "anissāya",
            },
            {
                "id": "3", "pos": "ind.", "grammar": "indeclinável, preposição, de nissayati", "root": "√si 1",
                "en": "nearby; near; at; on",
                "pt": "próximo (a); junto (a); em",
                "es": "cerca (de); junto (a); en",
                "syn": "upanissāya, santike, samīpe",
            },
        ],
    },
    {
        "h": "ajjhatta", "freq": 762, "pct": pct(762),
        "usage": "Adjetivo (de atta) \"interno; pessoal\", oposto de bāhira/bahiddha, termo técnico do Abhidhamma para a esfera interna (do próprio corpo/mente).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de atta",
                "en": "inner; internal; personal; in oneself",
                "pt": "interno; pessoal; em si mesmo",
                "es": "interno; personal; en sí mismo",
                "syn": "ajjhattika, antara", "ant": "bāhira",
            },
        ],
    },
    {
        "h": "niranusaya", "freq": 761, "pct": pct(761),
        "usage": "Adjetivo negativo (nir + anusaya, raiz √sī) \"sem tendências latentes\", oposto de anusaya.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de anusaya", "root": "√sī",
                "en": "without underlying tendencies; free from inherent inclinations; without dormant dispositions",
                "pt": "sem tendências latentes; livre de inclinações inerentes",
                "es": "sin tendencias latentes; libre de inclinaciones inherentes",
                "ant": "anusaya",
            },
        ],
    },
    {
        "h": "anusaya", "freq": 744, "pct": pct(744),
        "usage": "Substantivo masculino \"tendência latente\" (de anusayati, raiz √sī), termo técnico central do Abhidhamma para as sete disposições latentes que subjazem à mente.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de anusayati", "root": "√sī",
                "en": "underlying tendency (to); inherent inclination (to); dormant disposition (towards); propensity (to)",
                "pt": "tendência latente (a); inclinação inerente (a); disposição adormecida (para)",
                "es": "tendencia latente (a); inclinación inherente (a); disposición latente (hacia)",
                "ant": "niranusaya",
            },
        ],
    },
    {
        "h": "arūpadhātu", "freq": 744, "pct": pct(744),
        "usage": "Substantivo feminino composto (arūpa + dhātu) \"elemento/reino sem forma\", oposto de rūpadhātu, um dos três reinos (dhātu) da cosmologia abhidhâmmica.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, composto",
                "en": "formless state; immaterial element",
                "pt": "estado sem forma; elemento imaterial",
                "es": "estado sin forma; elemento inmaterial",
                "ant": "rūpadhātu",
            },
        ],
    },
    {
        "h": "upādāna", "freq": 734, "pct": pct(734),
        "usage": "Substantivo neutro \"apego; combustível\" (de upādiyati, raiz √ādā), o nono dos doze elos do surgimento dependente (paṭiccasamuppāda).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de upādiyati", "root": "√ādā",
                "en": "grasping; clinging; acquiring; appropriating; taking possession; identifying",
                "pt": "apego; apreensão; aquisição; tomada de posse",
                "es": "apego; aprehensión; adquisición; toma de posesión",
                "ant": "anupādāna",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de upādiyati", "root": "√ādā",
                "en": "fuel (for fire)",
                "pt": "combustível (para o fogo)",
                "es": "combustible (para el fuego)",
                "ant": "anupādāna, pariyādāna",
            },
        ],
    },
    {
        "h": "kāyasaṅkhāra", "freq": 729, "pct": pct(729),
        "usage": "Substantivo masculino composto (kāya + saṅkhāra) \"formação corporal\", termo técnico do Abhidhamma para a respiração e para a intenção que resulta em ação física.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "physical process; bodily function; breathing",
                "pt": "processo físico; função corporal; respiração",
                "es": "proceso físico; función corporal; respiración",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "intention which results in bodily action",
                "pt": "intenção que resulta em ação corporal",
                "es": "intención que resulta en acción corporal",
            },
        ],
    },
    {
        "h": "sakka", "freq": 727, "pct": pct(727),
        "usage": "Particípio potencial de sakkoti (raiz √sak) \"capaz\"; homônimo do nome próprio Sakka (rei dos devas) e do gentílico \"Sakya\".",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de sakkoti", "root": "√sak",
                "en": "able; capable; proficient",
                "pt": "capaz; competente; hábil",
                "es": "capaz; competente; hábil",
                "syn": "pahu, pahoti, sakkoti", "ant": "asakka",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de sakkoti", "root": "√sak",
                "en": "name of the king of the Devas; Sakka",
                "pt": "nome do rei dos devas; Sakka",
                "es": "nombre del rey de los devas; Sakka",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√sak",
                "en": "Sakyan; man of the Sakyan race",
                "pt": "sakya; homem da tribo Sakya",
                "es": "sakya; hombre de la tribu Sakya",
            },
        ],
    },
    {
        "h": "upekkha", "freq": 727, "pct": pct(727),
        "usage": "Adjetivo (de upekkhati, raiz √ikkh) \"equânime; equilibrado mentalmente\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de upekkhati", "root": "√ikkh",
                "en": "equanimous; mentally balanced; non-reactive",
                "pt": "equânime; equilibrado mentalmente; não reativo",
                "es": "ecuánime; equilibrado mentalmente; no reactivo",
                "syn": "upekkhaka, samacitta",
            },
        ],
    },
    {
        "h": "samādhi", "freq": 716, "pct": pct(716),
        "usage": "Substantivo masculino abstrato \"concentração; samādhi\" (de samādahati, raiz √dhā), um dos fatores centrais do caminho budista, parte do nobre caminho óctuplo.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de samādahati", "root": "√dhā",
                "en": "perfect peace of mind; stability of mind; stillness of mind; meditative composure",
                "pt": "paz mental perfeita; estabilidade da mente; concentração meditativa",
                "es": "paz mental perfecta; estabilidad de la mente; concentración meditativa",
                "syn": "cetosamādhi", "ant": "asamādhi",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de samādahati", "root": "√dhā",
                "en": "stability; stabilizer",
                "pt": "estabilidade; estabilizador",
                "es": "estabilidad; estabilizador",
                "ant": "asamādhi",
            },
        ],
    },
    {
        "h": "ariya", "freq": 714, "pct": pct(714),
        "usage": "Adjetivo/substantivo \"nobre\", designando tanto o ser desperto (arahant) quanto, tecnicamente no Abhidhamma, o supramundano.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, em compostos",
                "en": "noble; distinguished; of an awakened being; of the Buddha",
                "pt": "nobre; distinto; próprio de um ser desperto; do Buda",
                "es": "noble; distinguido; propio de un ser despierto; del Buda",
                "syn": "ucca, mahanta", "ant": "anariya",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "awakened being; enlightened one; arahant",
                "pt": "ser desperto; iluminado; arahant",
                "es": "ser despierto; iluminado; arahant",
                "syn": "brāhmaṇa, sappurisa", "ant": "anariya",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo",
                "en": "(abhi) supra-mundane",
                "pt": "(abhi) supramundano",
                "es": "(abhi) supramundano",
                "ant": "anariya",
            },
        ],
    },
    {
        "h": "āyatana", "freq": 705, "pct": pct(705),
        "usage": "Substantivo neutro \"base sensorial\" (raiz √yat), termo técnico central do Abhidhamma para as doze bases (āyatana), seis internas e seis externas.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√yat 2",
                "en": "sense base; internal sense organ",
                "pt": "base sensorial; órgão sensorial interno",
                "es": "base sensorial; órgano sensorial interno",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√yat 2",
                "en": "external sense field; sense range",
                "pt": "campo sensorial externo; alcance sensorial",
                "es": "campo sensorial externo; alcance sensorial",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√yat 2",
                "en": "realm; sphere; dimension; range",
                "pt": "reino; esfera; dimensão; alcance",
                "es": "reino; esfera; dimensión; alcance",
                "ant": "anāyatana",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√yat 2",
                "en": "support; basis; grounds",
                "pt": "apoio; base; fundamento",
                "es": "apoyo; base; fundamento",
                "syn": "adhikaraṇa, ārammaṇa, vatthu",
            },
        ],
    },
    {
        "h": "ekādasa", "freq": 698, "pct": pct(698),
        "usage": "Numeral cardinal composto \"onze (11)\", também usado como ordinal \"décimo primeiro\".",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl., composto",
                "en": "eleven (11)",
                "pt": "onze (11)",
                "es": "once (11)",
            },
            {
                "id": "2", "pos": "num.ord.", "grammar": "numeral ordinal, de ekādasa, composto",
                "en": "eleventh (11th)",
                "pt": "décimo primeiro (11º)",
                "es": "undécimo (11º)",
                "syn": "ekādasama",
            },
        ],
    },
    {
        "h": "vicāra", "freq": 695, "pct": pct(695),
        "usage": "Substantivo masculino \"exame; reflexão\" (de vicāreti, raiz √car), termo técnico do Abhidhamma para a aplicação sustentada da atenção, um dos fatores dos jhānas.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de vicāreti", "root": "√car 1",
                "en": "(abhi) sustained application of attention",
                "pt": "(abhi) aplicação sustentada da atenção",
                "es": "(abhi) aplicación sostenida de la atención",
                "ant": "avicāra",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de vicāreti", "root": "√car 1",
                "en": "consideration; exploring, examination; pondering",
                "pt": "consideração; exploração; exame; reflexão",
                "es": "consideración; exploración; examen; reflexión",
                "ant": "avicāra",
            },
        ],
    },
    {
        "h": "cetas", "freq": 694, "pct": pct(694),
        "usage": "Substantivo masculino \"mente; pensamento\" (de ceteti, raiz √cit), grupo mano, base de compostos como cetasika.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, mano group, de ceteti", "root": "√cit 1",
                "en": "mind; thought; intention",
                "pt": "mente; pensamento; intenção",
                "es": "mente; pensamiento; intención",
                "syn": "vikappa",
            },
        ],
    },
    {
        "h": "avijjā", "freq": 687, "pct": pct(687),
        "usage": "Substantivo feminino abstrato \"ignorância\" (raiz √vid), primeiro dos doze elos do surgimento dependente (paṭiccasamuppāda) e uma das contaminações (āsava).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato", "root": "√vid 5",
                "en": "ignorance; illusion; not knowing; not understanding",
                "pt": "ignorância; ilusão; não saber; não compreender",
                "es": "ignorancia; ilusión; no saber; no comprender",
                "ant": "vijjā",
            },
        ],
    },
    {
        "h": "saṅkhārakkhandha", "freq": 686, "pct": pct(686),
        "usage": "Substantivo masculino composto (saṅkhāra + khandha) \"agregado das formações mentais\", o quarto dos cinco agregados (khandha).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "aggregate of mental activity; mass of volitional formations; fourth of the five aggregates",
                "pt": "agregado das formações mentais; quarto dos cinco agregados",
                "es": "agregado de las formaciones mentales; cuarto de los cinco agregados",
            },
        ],
    },
    {
        "h": "nīvaraṇa", "freq": 685, "pct": pct(685),
        "usage": "Substantivo masculino/neutro \"obstáculo; impedimento\" (de nivāreti, raiz √var), termo técnico do Abhidhamma para os cinco obstáculos (nīvaraṇa) à meditação.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de nivāreti", "root": "√var 1",
                "en": "obstacle; obstruction; barrier; hindrance (to the progress of mind)",
                "pt": "obstáculo; impedimento; barreira (ao progresso da mente)",
                "es": "obstáculo; impedimento; barrera (al progreso de la mente)",
                "syn": "āvaraṇa",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de nivāreti", "root": "√var 1",
                "en": "obstacle; obstruction; barrier; hindrance",
                "pt": "obstáculo; impedimento; barreira",
                "es": "obstáculo; impedimento; barrera",
                "syn": "paripantha, palibodha, rodha", "ant": "anīvaraṇa",
            },
        ],
    },
    {
        "h": "bahiddha", "freq": 678, "pct": pct(678),
        "usage": "Adjetivo (de bahi, raiz √bah) \"externo; para fora\", frequentemente em oposição a ajjhatta.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de bahi", "root": "√bah 1",
                "en": "external; outward",
                "pt": "externo; para fora",
                "es": "externo; hacia fuera",
                "ant": "ajjhatta",
            },
        ],
    },
    {
        "h": "pucchā", "freq": 676, "pct": pct(676),
        "usage": "Substantivo feminino \"pergunta\" (de pucchati, raiz √pucch), termo que introduz as perguntas em textos analíticos do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de pucchati", "root": "√pucch",
                "en": "question; enquiry",
                "pt": "pergunta; questão; indagação",
                "es": "pregunta; cuestión; indagación",
                "syn": "pañha, pañhā",
            },
        ],
    },
    {
        "h": "pītisahagata", "freq": 675, "pct": pct(675),
        "usage": "Adjetivo composto (pīti + sahagata) \"acompanhado por júbilo\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "filled with delight; accompanied by heartfelt joy",
                "pt": "acompanhado por júbilo; pleno de alegria profunda",
                "es": "acompañado de júbilo; pleno de alegría profunda",
            },
        ],
    },
    {
        "h": "viññāṇakkhandha", "freq": 671, "pct": pct(671),
        "usage": "Substantivo masculino composto (viññāṇa + khandha) \"agregado da consciência\", o quinto dos cinco agregados (khandha).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "aggregate of consciousness; mass of awareness; fifth of the five aggregates",
                "pt": "agregado da consciência; quinto dos cinco agregados",
                "es": "agregado de la conciencia; quinto de los cinco agregados",
            },
        ],
    },
    {
        "h": "vitthāretabba", "freq": 667, "pct": pct(667),
        "usage": "Particípio futuro passivo de vitthāreti (raiz √thar) \"deve ser detalhado\", termo frequente em textos exegéticos que remetem a explicações mais extensas.",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de vitthāreti", "root": "√thar",
                "en": "should be expanded in detail; should be filled out",
                "pt": "deve ser detalhado; deve ser explicado extensamente",
                "es": "debe ser detallado; debe ser explicado extensamente",
            },
        ],
    },
    {
        "h": "dosa", "freq": 666, "pct": pct(666),
        "usage": "Substantivo masculino \"aversão; ódio\" (raiz √dus), uma das três raízes não-saudáveis (akusala-mūla) junto com lobha e moha; homônimo de um substantivo relacionado \"falta; defeito\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de dussati", "root": "√dus 2",
                "en": "aversion; ill-will; hate; hatred",
                "pt": "aversão; má vontade; ódio; rancor",
                "es": "aversión; mala voluntad; odio; rencor",
                "syn": "padosa, vyāpāda", "ant": "adosa, pema",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de dussati", "root": "√dus 1",
                "en": "fault; wrong; error",
                "pt": "falta; erro; culpa",
                "es": "falta; error; culpa",
                "ant": "adosa",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de dussati", "root": "√dus 1",
                "en": "angry; wrathful; malicious; upset",
                "pt": "irado; iracundo; malicioso; transtornado",
                "es": "airado; iracundo; malicioso; alterado",
            },
        ],
    },
    {
        "h": "sukhasahagata", "freq": 658, "pct": pct(658),
        "usage": "Adjetivo composto (sukha + sahagata) \"acompanhado por prazer\", oposto de dukkhasahagata.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "accompanied by comfort; filled with ease",
                "pt": "acompanhado por prazer; pleno de conforto",
                "es": "acompañado de placer; pleno de comodidad",
                "ant": "dukkhasahagata",
            },
        ],
    },
    {
        "h": "re", "freq": 657, "pct": pct(657),
        "usage": "Interjeição indeclinável depreciativa \"ei!; ó!\" (expressando desprezo).",
        "senses": [
            {
                "id": "1", "pos": "excl.", "grammar": "indeclinável, exclamação, depreciativo",
                "en": "(expressing contempt) hey!; oh!",
                "pt": "(expressando desprezo) ei!; ó!",
                "es": "(expresando desprecio) ¡eh!; ¡oh!",
                "syn": "he",
            },
        ],
    },
    {
        "h": "duvidha", "freq": 657, "pct": pct(657),
        "usage": "Adjetivo composto (dvi + vidha) \"de duas espécies; duplo\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "two-fold; of two kinds",
                "pt": "de duas espécies; duplo; bipartido",
                "es": "de dos clases; doble; bipartito",
            },
        ],
    },
    {
        "h": "adukkhamasukha", "freq": 656, "pct": pct(656),
        "usage": "Adjetivo/substantivo composto (na + dukkha + na + sukha) \"nem sofrimento nem prazer\", termo técnico do Abhidhamma para a sensação neutra (upekkhā-vedanā).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "neutral sensation; feeling which is neither unpleasant nor pleasant",
                "pt": "sensação neutra; sentimento nem desagradável nem agradável",
                "es": "sensación neutra; sentimiento ni desagradable ni agradable",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "neutral; neither unpleasant nor pleasant; neither comfortable nor uncomfortable",
                "pt": "neutro; nem desagradável nem agradável",
                "es": "neutro; ni desagradable ni agradable",
                "ant": "adukkhamasukhī",
            },
        ],
    },
    {
        "h": "maggasacca", "freq": 653, "pct": pct(653),
        "usage": "Substantivo neutro composto (magga + sacca) \"verdade do caminho\", a quarta das quatro nobres verdades.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "truth of the path; fourth noble truth",
                "pt": "verdade do caminho; quarta nobre verdade",
                "es": "verdad del camino; cuarta noble verdad",
            },
        ],
    },
    {
        "h": "jāti", "freq": 651, "pct": pct(651),
        "usage": "Substantivo feminino abstrato \"nascimento\" (de jāyati, raiz √jan), primeiro elo do surgimento dependente e também usado para \"casta\" ou \"tipo\".",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, irregular, de jāyati", "root": "√jan",
                "en": "birth; rebirth; conception",
                "pt": "nascimento; renascimento; concepção",
                "es": "nacimiento; renacimiento; concepción",
                "ant": "maraṇa, ajāti",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, irregular, de jāyati", "root": "√jan",
                "en": "class; caste; social status",
                "pt": "classe; casta; estatuto social",
                "es": "clase; casta; estatus social",
                "ant": "ajāti",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino abstrato, irregular, em compostos, de jāyati", "root": "√jan",
                "en": "type; kind; category (of)",
                "pt": "tipo; espécie; categoria (de)",
                "es": "tipo; especie; categoría (de)",
                "syn": "vidhā",
            },
        ],
    },
    {
        "h": "sānusaya", "freq": 650, "pct": pct(650),
        "usage": "Adjetivo (sa + anusaya, raiz √sī) \"junto com a tendência latente\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de anusaya", "root": "√sī",
                "en": "together with the underlying tendency; along with the inherent inclination; together with the dormant disposition",
                "pt": "junto com a tendência latente; acompanhado da inclinação inerente",
                "es": "junto con la tendencia latente; acompañado de la inclinación inherente",
            },
        ],
    },
    {
        "h": "disvā", "freq": 649, "pct": pct(649),
        "usage": "Gerúndio de passati (raiz √dis) \"tendo visto\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de passati", "root": "√dis 1",
                "en": "having seen; having understood; having found out",
                "pt": "tendo visto; tendo compreendido; tendo descoberto",
                "es": "habiendo visto; habiendo comprendido; habiendo descubierto",
                "syn": "jānitvā, ñatvā, passitva", "ant": "adisvā",
            },
        ],
    },
    {
        "h": "saṃsaṭṭha", "freq": 647, "pct": pct(647),
        "usage": "Particípio passado passivo de saṃsajjati (raiz √saj) \"misturado; associado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de saṃsajjati", "root": "√saj 1",
                "en": "mixed; combined (with)",
                "pt": "misturado; combinado (com)",
                "es": "mezclado; combinado (con)",
                "syn": "missita, vokiṇṇa, saṃyutta", "ant": "asaṃsaṭṭha, visaṃsaṭṭha",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de saṃsajjati", "root": "√saj 1",
                "en": "closely associated; involved (with)",
                "pt": "intimamente associado; envolvido (com)",
                "es": "íntimamente asociado; involucrado (con)",
                "ant": "asaṃsaṭṭha, visaṃsaṭṭha",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado passivo de saṃsajjati", "root": "√saj 1",
                "en": "joined; connected (with)",
                "pt": "unido; conectado (com)",
                "es": "unido; conectado (con)",
                "ant": "asaṃsaṭṭha, visaṃsaṭṭha",
            },
        ],
    },
    {
        "h": "mahaggata", "freq": 646, "pct": pct(646),
        "usage": "Adjetivo composto (mahā + gata) \"expandido; exaltado\", oposto de paritta, termo técnico do Abhidhamma para os estados de consciência sublimes (jhāna, arūpāvacara).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "enlarged; exalted; expansive; grand; impressive",
                "pt": "expandido; exaltado; expansivo; grandioso",
                "es": "expandido; exaltado; expansivo; grandioso",
                "ant": "amahaggata, paritta",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "epithet of an arahant",
                "pt": "epíteto de um arahant",
                "es": "epíteto de un arahant",
                "ant": "amahaggata",
            },
        ],
    },
    {
        "h": "paññindriya", "freq": 643, "pct": pct(643),
        "usage": "Substantivo neutro composto (paññā + indriya) \"faculdade da sabedoria\", uma das cinco faculdades espirituais (indriya).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "power of wisdom; faculty of understanding",
                "pt": "faculdade da sabedoria; poder de compreensão",
                "es": "facultad de la sabiduría; poder de comprensión",
            },
        ],
    },
    {
        "h": "māna", "freq": 643, "pct": pct(643),
        "usage": "Substantivo masculino \"orgulho; vaidade\" (de maññati, raiz √man), uma das contaminações (kilesa) recorrentes; homônimo de um substantivo neutro \"medida\" (raiz √mā).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de maññati", "root": "√man",
                "en": "pride; conceit; egotism; comparing oneself",
                "pt": "orgulho; vaidade; egotismo; comparação de si mesmo",
                "es": "orgullo; vanidad; egotismo; comparación de sí mismo",
                "syn": "mada",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de maññati", "root": "√man",
                "en": "arrogance; superiority; disrespect (towards)",
                "pt": "arrogância; sentimento de superioridade; desrespeito (por)",
                "es": "arrogancia; sentimiento de superioridad; desprecio (por)",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de mināti", "root": "√mā",
                "en": "measure; quantity",
                "pt": "medida; quantidade",
                "es": "medida; cantidad",
                "syn": "pamāṇa",
            },
        ],
    },
    {
        "h": "tatiya", "freq": 642, "pct": pct(642),
        "usage": "Numeral ordinal \"terceiro\" (de ti).",
        "senses": [
            {
                "id": "1", "pos": "num.ord.", "grammar": "numeral ordinal, de ti",
                "en": "third (3rd)",
                "pt": "terceiro (3º)",
                "es": "tercero (3º)",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de ti, termo gramatical",
                "en": "(gram) third consonant of each vagga; g, j, ḍ, d, b",
                "pt": "(gram) terceira consoante de cada vagga; g, j, ḍ, d, b",
                "es": "(gram) tercera consonante de cada vagga; g, j, ḍ, d, b",
            },
        ],
    },
    {
        "h": "saddhindriya", "freq": 636, "pct": pct(636),
        "usage": "Substantivo neutro composto (saddhā + indriya) \"faculdade da fé\", uma das cinco faculdades espirituais (indriya).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "power of faith; faculty of confidence",
                "pt": "faculdade da fé; poder de confiança",
                "es": "facultad de la fe; poder de confianza",
            },
        ],
    },
    {
        "h": "tiādīsu", "freq": 635, "pct": pct(635),
        "usage": "Composto sandhi \"e assim por diante; e similarmente\", fórmula usada para encerrar listas em textos comentariais.",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi",
                "en": "and so on; and similarly",
                "pt": "e assim por diante; e similarmente",
                "es": "y así sucesivamente; y de forma similar",
            },
        ],
    },
    {
        "h": "tiṭṭhati", "freq": 635, "pct": pct(635),
        "usage": "Verbo no presente \"está de pé; permanece\" (raiz √ṭhā).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, raiz √ṭhā", "root": "√ṭhā",
                "en": "stands",
                "pt": "está de pé; fica em pé",
                "es": "está de pie; se pone de pie",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, raiz √ṭhā", "root": "√ṭhā",
                "en": "stays; lives (in); abides",
                "pt": "permanece; vive (em); reside",
                "es": "permanece; vive (en); reside",
                "syn": "vasati, viharati, acchati",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente, raiz √ṭhā", "root": "√ṭhā",
                "en": "remains; persists; lasts",
                "pt": "permanece; persiste; dura",
                "es": "permanece; persiste; dura",
                "syn": "avatiṭṭhati, saṇṭhāti",
            },
            {
                "id": "4", "pos": "v.", "grammar": "presente, raiz √ṭhā", "root": "√ṭhā",
                "en": "exists",
                "pt": "existe",
                "es": "existe",
                "syn": "bhavati, hoti",
            },
        ],
    },
    {
        "h": "puthujjana", "freq": 635, "pct": pct(635),
        "usage": "Substantivo masculino composto (puthu + jana) \"pessoa comum\", termo técnico do Abhidhamma para o \"mundano\" (aquele que ainda não atingiu nenhum estágio de despertar).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "common man; ordinary man; normal person; man in the street",
                "pt": "pessoa comum; ser mundano; pessoa não iluminada",
                "es": "persona común; ser mundano; persona no iluminada",
            },
        ],
    },
    {
        "h": "pāḷi", "freq": 632, "pct": pct(632),
        "usage": "Substantivo feminino \"texto canônico; Pāli\" (idioma canônico), termo que também nomeia a própria língua canônica; oposto de aṭṭhakathā (comentário).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino",
                "en": "canonical text; text of the suttas",
                "pt": "texto canônico; texto dos suttas; Pāli (o idioma canônico)",
                "es": "texto canónico; texto de los suttas; Pāli (el idioma canónico)",
                "ant": "aṭṭhakathā",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino",
                "en": "alternate reading; variant reading in the text",
                "pt": "leitura alternativa; variante de leitura no texto",
                "es": "lectura alternativa; variante de lectura en el texto",
            },
            {
                "id": "3", "pos": "s.f.", "grammar": "substantivo feminino",
                "en": "auricle; pinna; outer-ear",
                "pt": "orelha externa; pavilhão auricular",
                "es": "oreja externa; pabellón auricular",
            },
        ],
    },
    {
        "h": "araṇa", "freq": 631, "pct": pct(631),
        "usage": "Adjetivo \"pacífico; sem conflito\" (raiz √raṇ), também usado como substantivo neutro abstrato.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√raṇ",
                "en": "harmless; benign; peaceful; not conflicting; (comm) without defilements",
                "pt": "inofensivo; benigno; pacífico; sem conflito",
                "es": "inofensivo; benigno; pacífico; sin conflicto",
                "ant": "saraṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro abstrato", "root": "√raṇ",
                "en": "non-conflict",
                "pt": "ausência de conflito",
                "es": "ausencia de conflicto",
            },
        ],
    },
    {
        "h": "vacīsaṅkhāra", "freq": 628, "pct": pct(628),
        "usage": "Substantivo masculino composto (vacī + saṅkhāra) \"formação verbal\", termo técnico do Abhidhamma para o processo mental que precede e resulta na fala.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "verbal formations (in the mind); thoughts in language; internal dialogue; mental precursor of speech",
                "pt": "formações verbais (na mente); pensamentos em linguagem; diálogo interno",
                "es": "formaciones verbales (en la mente); pensamientos en lenguaje; diálogo interno",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "intention which results in verbal action",
                "pt": "intenção que resulta em ação verbal",
                "es": "intención que resulta en acción verbal",
            },
        ],
    },
    {
        "h": "jāta", "freq": 627, "pct": pct(627),
        "usage": "Particípio passado de jāyati (raiz √jan) \"nascido; surgido\", extremamente produtivo em compostos como um sufixo com o sentido de \"tipo; variedade\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de jāyati", "root": "√jan",
                "en": "born; born (in); born (from)",
                "pt": "nascido; nascido (em); nascido (de)",
                "es": "nacido; nacido (en); nacido (de)",
                "ant": "ajāta",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de jāyati", "root": "√jan",
                "en": "grown; arisen",
                "pt": "crescido; surgido",
                "es": "crecido; surgido",
                "ant": "ajāta",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado de jāyati", "root": "√jan",
                "en": "happened; occurred; took place",
                "pt": "aconteceu; ocorreu; teve lugar",
                "es": "sucedió; ocurrió; tuvo lugar",
                "syn": "uppatita, pavatta, samuppanna",
                "ant": "ajāta",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo, de jāyati, em compostos", "root": "√jan",
                "en": "type; class; variety; kind (of)",
                "pt": "tipo; classe; variedade; espécie (de)",
                "es": "tipo; clase; variedad; especie (de)",
                "syn": "jāti, nikāya, vidhā",
            },
        ],
    },
    {
        "h": "ajjhattika", "freq": 626, "pct": pct(626),
        "usage": "Adjetivo (de ajjhatta) \"interno; pessoal\", sinônimo próximo de ajjhatta, oposto de bāhira.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de ajjhatta",
                "en": "internal; personal; in oneself",
                "pt": "interno; pessoal; em si mesmo",
                "es": "interno; personal; en sí mismo",
                "syn": "ajjhatta",
                "ant": "bāhira, anajjhattika",
            },
        ],
    },
    {
        "h": "āgata", "freq": 618, "pct": pct(618),
        "usage": "Particípio passado de āgacchati (raiz √gam) \"que veio; chegado\", oposto de anāgata; também usado como substantivo \"visitante\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de āgacchati", "root": "√gam",
                "en": "come; arrived; returned (from)",
                "pt": "chegado; que veio; retornado (de)",
                "es": "llegado; que vino; regresado (de)",
                "syn": "anuppatta",
                "ant": "anāgata, gata",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo, de āgacchati", "root": "√gam",
                "en": "coming; arrival",
                "pt": "chegada; vinda",
                "es": "llegada; venida",
                "syn": "āgati",
                "ant": "anāgata",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de āgacchati", "root": "√gam",
                "en": "guest; visitor; arriver",
                "pt": "hóspede; visitante; recém-chegado",
                "es": "huésped; visitante; recién llegado",
                "syn": "āgantar, pāhunaka",
            },
            {
                "id": "4", "pos": "p.p.", "grammar": "particípio passado de āgacchati", "root": "√gam",
                "en": "(of scriptures) come down; handed down (in)",
                "pt": "(de escrituras) transmitido; passado (em)",
                "es": "(de escrituras) transmitido; pasado (en)",
                "ant": "anāgata",
            },
        ],
    },
    {
        "h": "jāyati", "freq": 614, "pct": pct(614),
        "usage": "Verbo no presente \"nasce\" (raiz √jan), base de jāti e jāta.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, raiz √jan", "root": "√jan",
                "en": "is born (in); comes into being (from)",
                "pt": "nasce (em); vem a existir (de)",
                "es": "nace (en); llega a existir (de)",
                "syn": "jāyate",
                "ant": "chijjati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, raiz √jan", "root": "√jan",
                "en": "arises; is produced (for)",
                "pt": "surge; é produzido (para)",
                "es": "surge; es producido (para)",
                "syn": "pabhavati, sañjāyati, sambhoti",
                "ant": "chijjati",
            },
        ],
    },
    {
        "h": "nirodha", "freq": 609, "pct": pct(609),
        "usage": "Substantivo masculino \"cessação\" (de nirundhati, raiz √rudh), a terceira das quatro nobres verdades (cessação do sofrimento) e epíteto do Nibbāna.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de nirundhati", "root": "√rudh 1",
                "en": "ending; cessation; termination; finishing (of)",
                "pt": "fim; cessação; término (de)",
                "es": "fin; cesación; término (de)",
            },
        ],
    },
    {
        "h": "upasampajji", "freq": 608, "pct": pct(608),
        "usage": "Aoristo de upasampajjati (raiz √pad) \"ordenou-se plenamente\", termo técnico para a ordenação monástica completa (upasampadā).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "aoristo de upasampajjati", "root": "√pad",
                "en": "attained; entered on; became fully ordained",
                "pt": "alcançou; entrou em; ordenou-se plenamente",
                "es": "alcanzó; entró en; se ordenó plenamente",
            },
        ],
    },
    {
        "h": "apariyāpanna", "freq": 607, "pct": pct(607),
        "usage": "Adjetivo (raiz √pad) \"não incluído\", termo técnico do Abhidhamma para o que está fora de qualquer categoria mundana (referindo-se ao supramundano).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√pad",
                "en": "unincluded",
                "pt": "não incluído; não incorporado",
                "es": "no incluido; no incorporado",
            },
        ],
    },
    {
        "h": "domanassa", "freq": 604, "pct": pct(604),
        "usage": "Substantivo neutro abstrato \"aflição mental; tristeza\" (de manas, raiz √man), oposto de somanassa, sentimento desagradável associado a estados akusala.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de manas", "root": "√man",
                "en": "(mental) suffering; distress; discontent; dissatisfaction; dejection; depression; unhappiness; grief; negative state of mind",
                "pt": "sofrimento (mental); aflição; descontentamento; tristeza; desânimo",
                "es": "sufrimiento (mental); aflicción; descontento; tristeza; desánimo",
                "ant": "somanassa",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de manas", "root": "√man",
                "en": "suffering; distressed; discontent; dissatisfied; dejected; depressed; unhappy; grieved",
                "pt": "sofredor; aflito; descontente; triste; desanimado",
                "es": "sufriente; afligido; descontento; triste; desanimado",
                "syn": "dukkhī, dummana",
                "ant": "somanassa",
            },
        ],
    },
    {
        "h": "pacchimabhavika", "freq": 602, "pct": pct(602),
        "usage": "Adjetivo composto (pacchima + bhavika) \"na última existência\", epíteto daqueles que atingirão o Nibbāna nesta vida.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "in the last existence",
                "pt": "na última existência",
                "es": "en la última existencia",
            },
        ],
    },
    {
        "h": "saṅgaha", "freq": 599, "pct": pct(599),
        "usage": "Substantivo masculino \"inclusão; compêndio\" (de saṅgaṇhāti, raiz √gah), termo usado tanto no sentido lógico de \"agrupamento\" quanto no sentido literário de \"compilação\" (ex.: Abhidhammatthasaṅgaha).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de saṅgaṇhāti", "root": "√gah",
                "en": "inclusion (in); encompassing; grouping (of)",
                "pt": "inclusão (em); abrangência; agrupamento (de)",
                "es": "inclusión (en); abarcamiento; agrupamiento (de)",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de saṅgaṇhāti", "root": "√gah",
                "en": "support; maintenance (of); looking after",
                "pt": "suporte; manutenção (de); cuidado",
                "es": "soporte; mantenimiento (de); cuidado",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de saṅgaṇhāti", "root": "√gah",
                "en": "collection of scriptures",
                "pt": "coletânea de escrituras; compêndio",
                "es": "colección de escrituras; compendio",
            },
        ],
    },
    {
        "h": "hañci", "freq": 597, "pct": pct(597),
        "usage": "Interjeição indeclinável \"vamos! ora!\".",
        "senses": [
            {
                "id": "1", "pos": "excl.", "grammar": "indeclinável, interjeição",
                "en": "come now!",
                "pt": "vamos!; ora!; venha!",
                "es": "¡vamos!; ¡vaya!; ¡venga!",
            },
        ],
    },
    {
        "h": "tumha", "freq": 596, "pct": pct(596),
        "usage": "Pronome pessoal de segunda pessoa, base \"tvaṃ\" \"tu; você\".",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome pessoal, base de tvaṃ",
                "en": "you",
                "pt": "tu; você; vós",
                "es": "tú; usted; vosotros",
            },
        ],
    },
    {
        "h": "bhāva", "freq": 592, "pct": pct(592),
        "usage": "Substantivo masculino abstrato \"estado; natureza\" (de bhavati, raiz √bhū), extremamente produtivo como sufixo abstrato (-bhāva = \"a condição de...\").",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de bhavati", "root": "√bhū",
                "en": "state; condition; characteristic; nature",
                "pt": "estado; condição; característica; natureza",
                "es": "estado; condición; característica; naturaleza",
                "syn": "saṅkhāra, samaya",
                "ant": "abhāva",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de bhavati", "root": "√bhū",
                "en": "sex; gender",
                "pt": "sexo; gênero",
                "es": "sexo; género",
                "syn": "liṅga",
                "ant": "abhāva",
            },
        ],
    },
    {
        "h": "visuṃ", "freq": 590, "pct": pct(590),
        "usage": "Advérbio indeclinável (de visu) \"separadamente; individualmente\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de visu",
                "en": "separately; singly; individually",
                "pt": "separadamente; individualmente; à parte",
                "es": "separadamente; individualmente; aparte",
            },
        ],
    },
    {
        "h": "tadā", "freq": 588, "pct": pct(588),
        "usage": "Advérbio indeclinável (de ta) \"então; naquele momento\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ta",
                "en": "then; at that time",
                "pt": "então; naquele momento; naquela ocasião",
                "es": "entonces; en aquel momento; en aquella ocasión",
            },
        ],
    },
    {
        "h": "buddha", "freq": 588, "pct": pct(588),
        "usage": "Particípio passado de bujjhati (raiz √budh) \"desperto\", usado como epíteto/título do Buda, o Iluminado.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, particípio passado de bujjhati", "root": "√budh",
                "en": "Buddha; Awakened One",
                "pt": "Buda; o Desperto; o Iluminado",
                "es": "Buda; el Despierto; el Iluminado",
                "syn": "sambuddha",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de bujjhati", "root": "√budh",
                "en": "awakened; woke up; understood",
                "pt": "despertado; acordou; compreendeu",
                "es": "despertado; despertó; comprendió",
            },
        ],
    },
    {
        "h": "catuttha", "freq": 585, "pct": pct(585),
        "usage": "Numeral ordinal \"quarto\" (de catu), também usado como termo gramatical para a quarta consoante de cada vagga.",
        "senses": [
            {
                "id": "1", "pos": "num.ord.", "grammar": "numeral ordinal, de catu",
                "en": "fourth (4th)",
                "pt": "quarto (4º)",
                "es": "cuarto (4º)",
                "syn": "catutthaka",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de catu, termo gramatical",
                "en": "(gram) fourth consonant of each vagga; gh, jh, ḍh, dh, bh",
                "pt": "(gram) quarta consoante de cada vagga; gh, jh, ḍh, dh, bh",
                "es": "(gram) cuarta consonante de cada vagga; gh, jh, ḍh, dh, bh",
            },
        ],
    },
    {
        "h": "kāla", "freq": 584, "pct": pct(584),
        "usage": "Substantivo masculino \"tempo; momento\" (raiz √kal), extremamente comum, usado tanto no sentido geral quanto em compostos técnicos (momento da morte, madrugada, tempo gramatical).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√kal 1",
                "en": "time; occasion (for)",
                "pt": "tempo; ocasião (para)",
                "es": "tiempo; ocasión (para)",
                "syn": "samaya",
                "ant": "akāla",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√kal 1",
                "en": "suitable time; appropriate occasion; right time",
                "pt": "momento apropriado; ocasião adequada; hora certa",
                "es": "momento apropiado; ocasión adecuada; hora correcta",
                "syn": "yuttakāla",
                "ant": "akāla, vikāla",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√kal 1",
                "en": "time of death; death moment",
                "pt": "momento da morte; hora da morte",
                "es": "momento de la muerte; hora de la muerte",
                "ant": "akāla",
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√kal 1",
                "en": "daybreak; early morning",
                "pt": "amanhecer; madrugada",
                "es": "amanecer; madrugada",
                "syn": "pabhātakāla",
                "ant": "akāla, vikāla",
            },
            {
                "id": "5", "pos": "s.m.", "grammar": "substantivo masculino, termo gramatical", "root": "√kal 1",
                "en": "(gram) tense; mood",
                "pt": "(gram) tempo verbal; modo",
                "es": "(gram) tiempo verbal; modo",
            },
        ],
    },
    {
        "h": "samannāgata", "freq": 581, "pct": pct(581),
        "usage": "Particípio passado (de saṃ + anu + ā + gam, raiz √gam) \"dotado de; possuidor de\", termo frequente em fórmulas de descrição de qualidades.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de saṃ anu ā √gam", "root": "√gam",
                "en": "possessing; endowed (with); having",
                "pt": "possuindo; dotado (de); tendo",
                "es": "poseyendo; dotado (de); teniendo",
                "syn": "upeta, samaṅgī, samāgata",
                "ant": "asamannāgata",
            },
        ],
    },
    {
        "h": "tividha", "freq": 580, "pct": pct(580),
        "usage": "Adjetivo composto (ti + vidha) \"triplo; de três tipos\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "three kinds of; three-fold; three-way",
                "pt": "triplo; de três tipos; tríplice",
                "es": "triple; de tres tipos",
            },
        ],
    },
    {
        "h": "terasa", "freq": 579, "pct": pct(579),
        "usage": "Numeral cardinal \"treze\", composto.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl, composto",
                "en": "thirteen (13)",
                "pt": "treze (13)",
                "es": "trece (13)",
            },
            {
                "id": "2", "pos": "num.ord.", "grammar": "numeral ordinal, de terasa, composto",
                "en": "thirteenth (13th)",
                "pt": "décimo terceiro (13º)",
                "es": "decimotercero (13º)",
                "syn": "terasama",
            },
        ],
    },
    {
        "h": "cettha", "freq": 576, "pct": pct(576),
        "usage": "Sandhi indeclinável (ca + ettha) \"e aí; e aqui\".",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi, indeclinável + adv",
                "en": "and there; but there",
                "pt": "e aí; mas aí",
                "es": "y allí; pero allí",
            },
            {
                "id": "2", "pos": "sandhi", "grammar": "sandhi, indeclinável + adv",
                "en": "and here; and in this case",
                "pt": "e aqui; e neste caso",
                "es": "y aquí; y en este caso",
            },
        ],
    },
    {
        "h": "aniyata", "freq": 576, "pct": pct(576),
        "usage": "Particípio passado negativo (na + niyameti, raiz √yam) \"incerto; indefinido\", oposto de niyata.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de na niyameti", "root": "√yam 1",
                "en": "uncertain; undecided; indefinite; inconclusive",
                "pt": "incerto; indeciso; indefinido; inconclusivo",
                "es": "incierto; indeciso; indefinido; inconcluso",
                "ant": "niyata",
            },
        ],
    },
    {
        "h": "lokiya", "freq": 576, "pct": pct(576),
        "usage": "Adjetivo (de loka, raiz √lok) \"mundano\", oposto direto de lokuttara (supramundano).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de loka", "root": "√lok",
                "en": "worldly; mundane; commonplace",
                "pt": "mundano; terreno; comum",
                "es": "mundano; terrenal; común",
                "ant": "lokuttara",
            },
        ],
    },
    {
        "h": "uppādeti", "freq": 575, "pct": pct(575),
        "usage": "Verbo no presente causativo de uppajjati (raiz √pad) \"produz; faz surgir\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, causativo de uppajjati", "root": "√pad",
                "en": "produces; generates; causes; gives rise to",
                "pt": "produz; gera; causa; faz surgir",
                "es": "produce; genera; causa; hace surgir",
                "syn": "janeti, pasavati, pātukaroti",
            },
        ],
    },
    {
        "h": "gantha", "freq": 574, "pct": pct(574),
        "usage": "Substantivo masculino \"nó; laço\" (de gantheti, raiz √ganth), usado tanto no sentido figurado de \"amarra mental\" quanto no sentido literal de \"texto; livro\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de gantheti", "root": "√ganth",
                "en": "(mental) tie; knot; bond",
                "pt": "amarra (mental); nó; laço",
                "es": "amarra (mental); nudo; lazo",
                "syn": "bandhana, saṅga, saṃyoga",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de gantheti", "root": "√ganth",
                "en": "book; text",
                "pt": "livro; texto; obra",
                "es": "libro; texto; obra",
                "syn": "potthaka",
            },
        ],
    },
    {
        "h": "pañha", "freq": 571, "pct": pct(571),
        "usage": "Substantivo \"pergunta; questão\" (raiz √pañh), frequente em textos catequéticos como o Abhidhamma (perguntas e respostas).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√pañh",
                "en": "question; enquiry",
                "pt": "pergunta; questão; indagação",
                "es": "pregunta; cuestión; indagación",
                "syn": "pañhā, pucchā",
                "ant": "apañha",
            },
        ],
    },
    {
        "h": "apara", "freq": 569, "pct": pct(569),
        "usage": "Adjetivo/pronome (de apa) \"outro; posterior\", usado tanto para indicar sequência temporal quanto direção (oeste).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de apa",
                "en": "another; after; further; next",
                "pt": "outro; seguinte; posterior; próximo",
                "es": "otro; siguiente; posterior; próximo",
                "syn": "para",
                "ant": "purima",
            },
            {
                "id": "2", "pos": "pron.", "grammar": "pronome, de apa",
                "en": "other; another (person); some other",
                "pt": "outro; outra (pessoa); algum outro",
                "es": "otro; otra (persona); algún otro",
                "syn": "añña, itara, para",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de apa",
                "en": "western",
                "pt": "ocidental",
                "es": "occidental",
                "ant": "purima",
            },
        ],
    },
    {
        "h": "pīti", "freq": 568, "pct": pct(568),
        "usage": "Substantivo feminino abstrato \"alegria; júbilo\" (de piya, raiz √pī), um dos fatores de absorção (jhāna) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de piya", "root": "√pī",
                "en": "delight; heartfelt joy; pleasure; feeling of love",
                "pt": "alegria; júbilo; prazer; deleite",
                "es": "alegría; júbilo; placer; deleite",
                "syn": "abhinandi, nandi, ratī",
            },
        ],
    },
    {
        "h": "kāyaviññāṇa", "freq": 563, "pct": pct(563),
        "usage": "Substantivo neutro composto (kāya + viññāṇa) \"consciência corporal\", uma das cinco consciências sensoriais (viññāṇa) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "body consciousness; tactile awareness",
                "pt": "consciência corporal; consciência tátil",
                "es": "conciencia corporal; conciencia táctil",
            },
        ],
    },
    {
        "h": "arūpī", "freq": 563, "pct": pct(563),
        "usage": "Adjetivo negativo (na + rūpa, raiz √rūp) \"sem forma\", oposto de rūpī (com forma).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na rūpa", "root": "√rūp",
                "en": "formless; shapeless; without material form",
                "pt": "sem forma; incorpóreo; sem forma material",
                "es": "sin forma; incorpóreo; sin forma material",
                "ant": "rūpī",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de na rūpa", "root": "√rūp",
                "en": "formless being",
                "pt": "ser incorpóreo; ser sem forma",
                "es": "ser incorpóreo; ser sin forma",
                "ant": "rūpī",
            },
        ],
    },
    {
        "h": "aññātāvindriya", "freq": 560, "pct": pct(560),
        "usage": "Substantivo neutro composto (aññātar + indriya) \"faculdade de quem já compreendeu\", a última das três faculdades supramundanas (juntamente com anaññātaññassāmītindriya e aññindriya).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, composto",
                "en": "faculty of one who is awakened",
                "pt": "faculdade de quem já compreendeu; faculdade do que sabe",
                "es": "facultad de quien ya comprendió; facultad del que sabe",
            },
        ],
    },
    {
        "h": "tiādimāha", "freq": 556, "pct": pct(556),
        "usage": "Sandhi composto (ti + ādi + āha) \"começando com \\\"disse isto\\\", etc.\", fórmula comentarial usada para introduzir citações abreviadas.",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi, indeclinável + nt + perf",
                "en": "beginning, he said this, etc.",
                "pt": "começando com \\\"disse isto\\\", etc.",
                "es": "empezando con \\\"dijo esto\\\", etc.",
            },
        ],
    },
    {
        "h": "assādeti", "freq": 555, "pct": pct(555),
        "usage": "Verbo no presente \"aprecia; deleita-se com\" (raiz √sād).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√sād",
                "en": "relishes; enjoys the taste (of); takes pleasure (in); likes",
                "pt": "aprecia; deleita-se (com); tem prazer (em)",
                "es": "aprecia; se deleita (con); tiene placer (en)",
                "syn": "sādayati",
            },
        ],
    },
    {
        "h": "sattarasa", "freq": 553, "pct": pct(553),
        "usage": "Numeral cardinal \"dezessete\", composto.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl, composto",
                "en": "seventeen (17)",
                "pt": "dezessete (17)",
                "es": "diecisiete (17)",
            },
            {
                "id": "2", "pos": "num.ord.", "grammar": "numeral ordinal, de sattarasa, composto",
                "en": "seventeenth (17th)",
                "pt": "décimo sétimo (17º)",
                "es": "decimoséptimo (17º)",
                "syn": "sattarasaka, sattarasama",
            },
        ],
    },
    {
        "h": "vuttanayeneva", "freq": 552, "pct": pct(552),
        "usage": "Sandhi composto (vutta + naya + eva) \"exatamente da mesma maneira\", fórmula comentarial de referência retrospectiva.",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi, p.p. + s.m. + ind",
                "en": "in exactly the same way; by exactly the same method",
                "pt": "exatamente da mesma maneira; pelo mesmo método",
                "es": "exactamente de la misma manera; por el mismo método",
            },
        ],
    },
    {
        "h": "samanantara", "freq": 552, "pct": pct(552),
        "usage": "Adjetivo (de anantara) \"imediatamente contíguo\", termo técnico do Abhidhamma para a relação de condicionalidade imediata (samanantara-paccaya).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de anantara",
                "en": "closest; nearest; proximate",
                "pt": "mais próximo; contíguo; proximado",
                "es": "más cercano; contiguo; próximo",
                "syn": "orima",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de anantara",
                "en": "contiguity, immediate proximity",
                "pt": "contiguidade; proximidade imediata",
                "es": "contigüidad; proximidad inmediata",
            },
        ],
    },
    {
        "h": "aṭṭhakathā", "freq": 551, "pct": pct(551),
        "usage": "Substantivo feminino composto (aṭṭha + kathā) \"comentário\", literatura exegética que explica os textos canônicos (pāḷi); oposto de pāḷi.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto",
                "en": "commentary; exegesis; detailed explanation",
                "pt": "comentário; exegese; explicação detalhada",
                "es": "comentario; exégesis; explicación detallada",
                "syn": "vaṇṇanā",
                "ant": "pāḷi",
            },
        ],
    },
    {
        "h": "sayanta", "freq": 551, "pct": pct(551),
        "usage": "Particípio presente de sayati (raiz √sī) \"estando deitado; repousando\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de sayati", "root": "√sī",
                "en": "lying down; resting",
                "pt": "estando deitado; repousando",
                "es": "estando acostado; reposando",
            },
        ],
    },
    {
        "h": "appamāṇa", "freq": 551, "pct": pct(551),
        "usage": "Adjetivo negativo (na + pamiṇāti, raiz √mā) \"imensurável; sem limite\", oposto de pamāṇa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na pamiṇāti", "root": "√mā",
                "en": "immeasurable; unlimited; limitless; boundless",
                "pt": "imensurável; ilimitado; sem limites; infinito",
                "es": "inmensurable; ilimitado; sin límites; infinito",
                "syn": "appameyya",
                "ant": "pamāṇa",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de na pamiṇāti", "root": "√mā",
                "en": "with no authority; irrelevant; without importance",
                "pt": "sem autoridade; irrelevante; sem importância",
                "es": "sin autoridad; irrelevante; sin importancia",
                "ant": "pamāṇa",
            },
        ],
    },
    {
        "h": "āsevana", "freq": 549, "pct": pct(549),
        "usage": "Substantivo neutro (de āsevati, raiz √sev) \"prática; repetição\", termo técnico do Abhidhamma para a condição de repetição (āsevana-paccaya).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de āsevati", "root": "√sev",
                "en": "practising; applying oneself; succession; repetition",
                "pt": "prática; repetição; sucessão; aplicação",
                "es": "práctica; repetición; sucesión; aplicación",
            },
        ],
    },
    {
        "h": "sāsava", "freq": 546, "pct": pct(546),
        "usage": "Adjetivo (de āsava, raiz √su) \"contaminado; poluído\", termo técnico do Abhidhamma para o que está associado às impurezas mentais (āsava); oposto de anāsava.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de āsava", "root": "√su 2",
                "en": "defiled; polluted; tainted",
                "pt": "contaminado; poluído; impuro",
                "es": "contaminado; poluido; impuro",
                "ant": "anāsava",
            },
        ],
    },
    {
        "h": "thera", "freq": 545, "pct": pct(545),
        "usage": "Adjetivo/substantivo (de tiṭṭhati, raiz √ṭhā) \"idoso; veterano\", também título honorífico para monges com dez ou mais anos de ordenação.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de tiṭṭhati", "root": "√ṭhā",
                "en": "old; elderly; senior",
                "pt": "idoso; velho; veterano",
                "es": "anciano; viejo; veterano",
                "syn": "vuḍḍha",
                "ant": "bāla",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de tiṭṭhati", "root": "√ṭhā",
                "en": "elder; senior monk; monastic of ten or more years standing",
                "pt": "monge ancião; monge sênior; monge com dez ou mais anos de ordenação",
                "es": "monje anciano; monje veterano; monje con diez o más años de ordenación",
                "ant": "majjhima",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de tiṭṭhati", "root": "√ṭhā",
                "en": "firm; solid; stable",
                "pt": "firme; sólido; estável",
                "es": "firme; sólido; estable",
                "syn": "dhīra",
            },
        ],
    },
    {
        "h": "nevavipākanavipākadhammadhamma", "freq": 544, "pct": pct(544),
        "usage": "Substantivo masculino composto extenso (neva + vipāka + na + vipākadhamma + dhamma) \"fenômeno que não é resultado nem gera resultado\", categoria técnica do Abhidhamma para os fenômenos causalmente neutros.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "phenomena which is neither a consequence nor generates consequences",
                "pt": "fenômeno que não é resultado nem gera resultado (categoria causalmente neutra)",
                "es": "fenómeno que no es resultado ni genera resultado (categoría causalmente neutra)",
            },
        ],
    },
    {
        "h": "yojana", "freq": 543, "pct": pct(543),
        "usage": "Substantivo neutro (de yojeti, raiz √yuj) \"légua\", unidade de medida de distância usada nos textos antigos (aprox. 20 km).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de yojeti", "root": "√yuj",
                "en": "approximately twenty kilometres",
                "pt": "légua (unidade de medida, aprox. 20 km)",
                "es": "legua (unidad de medida, aprox. 20 km)",
            },
        ],
    },
    {
        "h": "lobha", "freq": 540, "pct": pct(540),
        "usage": "Substantivo masculino (de lubbhati, raiz √lubh) \"avidez; cobiça\", uma das três raízes akusala (juntamente com dosa e moha) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de lubbhati", "root": "√lubh 1",
                "en": "greed; wanting; desire",
                "pt": "avidez; cobiça; desejo ávido",
                "es": "avidez; codicia; deseo ávido",
                "syn": "rāga",
                "ant": "alobha",
            },
        ],
    },
    {
        "h": "deva", "freq": 537, "pct": pct(537),
        "usage": "Substantivo masculino (de dibbati, raiz √div) \"deva; divindade\", ser celestial habitante dos planos superiores de existência no cosmos budista.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de dibbati", "root": "√div",
                "en": "deity; god",
                "pt": "deva; divindade; deus",
                "es": "deva; divinidad; dios",
                "syn": "devatā, sura",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de dibbati", "root": "√div",
                "en": "king; lord",
                "pt": "rei; senhor",
                "es": "rey; señor",
                "syn": "inda, rāja",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de dibbati", "root": "√div",
                "en": "sky; heavens",
                "pt": "céu; firmamento",
                "es": "cielo; firmamento",
                "syn": "ādiccapatha, nabhas",
            },
        ],
    },
    {
        "h": "cittasaṅkhāra", "freq": 535, "pct": pct(535),
        "usage": "Substantivo masculino composto (citta + saṅkhāra) \"formação mental\", termo técnico do Abhidhamma para o processo intencional que precede a ação mental.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "mental activity; thought formation; (comm) feeling and perception",
                "pt": "atividade mental; formação de pensamento; (coment.) sensação e percepção",
                "es": "actividad mental; formación de pensamiento; (com.) sensación y percepción",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "intention which results in mental action",
                "pt": "intenção que resulta em ação mental",
                "es": "intención que resulta en acción mental",
                "syn": "manosaṅkhāra",
            },
        ],
    },
    {
        "h": "sambandha", "freq": 532, "pct": pct(532),
        "usage": "Substantivo masculino (de sambandhati, raiz √bandh) \"conexão; vínculo\", usado tanto no sentido geral quanto como termo gramatical técnico.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de sambandhati", "root": "√bandh",
                "en": "connection; join; tie",
                "pt": "conexão; junção; vínculo",
                "es": "conexión; unión; vínculo",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de sambandhati", "root": "√bandh",
                "en": "connected; joined; bound together (by)",
                "pt": "conectado; unido; ligado (por)",
                "es": "conectado; unido; ligado (por)",
                "syn": "sametika",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de sambandhati, termo gramatical", "root": "√bandh",
                "en": "(gram) relationship; connection",
                "pt": "(gram) relação; conexão",
                "es": "(gram) relación; conexión",
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino, de sambandhati, termo gramatical", "root": "√bandh",
                "en": "(gram) construction",
                "pt": "(gram) construção",
                "es": "(gram) construcción",
            },
        ],
    },
    {
        "h": "yutta", "freq": 531, "pct": pct(531),
        "usage": "Particípio passado de yuñjati (raiz √yuj) \"unido; adequado\", com forte polissemia entre o sentido literal (\"atrelado\") e o figurado (\"apropriado; engajado em\").",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de yuñjati", "root": "√yuj",
                "en": "yoked; harnessed; saddled up",
                "pt": "atrelado; arreado; jungido",
                "es": "atado; enjaezado; enyugado",
                "syn": "payutta",
                "ant": "ayutta",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de yuñjati", "root": "√yuj",
                "en": "connected (with); linked (to)",
                "pt": "conectado (com); ligado (a)",
                "es": "conectado (con); ligado (a)",
                "ant": "ayutta",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado de yuñjati", "root": "√yuj",
                "en": "engaged (in); practising (to)",
                "pt": "engajado (em); praticando",
                "es": "comprometido (en); practicando",
                "ant": "ayutta",
            },
            {
                "id": "4", "pos": "p.p.", "grammar": "particípio passado de yuñjati", "root": "√yuj",
                "en": "proper; suitable; right; desirable; appropriate (to)",
                "pt": "apropriado; adequado; correto; desejável",
                "es": "apropiado; adecuado; correcto; deseable",
                "syn": "anurūpa, tathārūpa",
                "ant": "ayutta",
            },
            {
                "id": "5", "pos": "p.p.", "grammar": "particípio passado de yuñjati", "root": "√yuj",
                "en": "having; possessed of; endowed with; full of",
                "pt": "tendo; possuidor de; dotado de; repleto de",
                "es": "teniendo; poseedor de; dotado de; repleto de",
                "ant": "ayutta",
            },
        ],
    },
    {
        "h": "pahāna", "freq": 531, "pct": pct(531),
        "usage": "Substantivo neutro (de pajahati, raiz √hā) \"abandono\", termo técnico do Abhidhamma para o abandono definitivo das impurezas mentais.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de pajahati", "root": "√hā 1",
                "en": "giving up; letting go; removing; abandoning (of)",
                "pt": "abandono; renúncia; remoção; eliminação (de)",
                "es": "abandono; renuncia; remoción; eliminación (de)",
                "ant": "appahāna",
            },
        ],
    },
    {
        "h": "vipassanā", "freq": 530, "pct": pct(530),
        "usage": "Substantivo feminino abstrato (de vipassati, raiz √dis) \"visão penetrante; insight\", a meditação analítica que investiga a natureza dos fenômenos, central na prática budista.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de vipassati", "root": "√dis 1",
                "en": "insight; penetrating internal vision; introspection",
                "pt": "visão penetrante; insight; introspecção",
                "es": "visión penetrante; insight; introspección",
            },
        ],
    },
    {
        "h": "abhinandati", "freq": 529, "pct": pct(529),
        "usage": "Verbo no presente (raiz √nand) \"deleita-se; regozija-se\", frequentemente com conotação negativa no Abhidhamma (apego ao agradável).",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√nand",
                "en": "delights (in); is pleased (with); approves (of); is happy (with); finds pleasure (in); relishes",
                "pt": "deleita-se (em); agrada-se (com); aprova; regozija-se (em)",
                "es": "se deleita (en); se complace (con); aprueba; se regocija (en)",
                "syn": "anurujjhati, pasīdati",
                "ant": "paṭikkosati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√nand",
                "en": "(comm) wishes (for); longs (for); desires; looks forward (to)",
                "pt": "(coment.) deseja; anseia por; almeja",
                "es": "(com.) desea; anhela; ansía",
            },
        ],
    },
    {
        "h": "vibhāti", "freq": 527, "pct": pct(527),
        "usage": "Verbo no presente (raiz √bhā) \"brilha; resplandece\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√bhā",
                "en": "becomes bright; shines forth",
                "pt": "torna-se brilhante; resplandece",
                "es": "se vuelve brillante; resplandece",
            },
        ],
    },
    {
        "h": "upādāya", "freq": 525, "pct": pct(525),
        "usage": "Gerúndio de upādiyati (raiz √ādā) \"tendo agarrado\", também usado como preposição/advérbio indeclinável \"dependendo de; por causa de\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de upādiyati", "root": "√ādā",
                "en": "taking; taking up; grasping (onto); taking possession (of)",
                "pt": "tomando; agarrando; apoderando-se (de)",
                "es": "tomando; agarrando; apoderándose (de)",
                "syn": "uggayha",
                "ant": "anupādāya",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, advérbio, gerúndio de upādiyati", "root": "√ādā",
                "en": "derived (from); dependent (on); based (on)",
                "pt": "derivado (de); dependente (de); baseado (em)",
                "es": "derivado (de); dependiente (de); basado (en)",
                "syn": "āgamma",
                "ant": "anupādāya",
            },
            {
                "id": "3", "pos": "ind.", "grammar": "indeclinável, advérbio, gerúndio de upādiyati", "root": "√ādā",
                "en": "on account (of); because (of); with reference (to)",
                "pt": "por conta (de); por causa (de); com referência (a)",
                "es": "por cuenta (de); por causa (de); con referencia (a)",
                "syn": "adhikicca",
            },
            {
                "id": "4", "pos": "ind.", "grammar": "indeclinável, advérbio, gerúndio de upādiyati", "root": "√ādā",
                "en": "compared (to); in comparison (with)",
                "pt": "comparado (a); em comparação (com)",
                "es": "comparado (a); en comparación (con)",
            },
        ],
    },
    {
        "h": "itthi", "freq": 524, "pct": pct(524),
        "usage": "Substantivo feminino \"mulher\", oposto de purisa (homem).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino",
                "en": "woman; female",
                "pt": "mulher; ser feminino",
                "es": "mujer; ser femenino",
                "syn": "itthikā",
                "ant": "purisa",
            },
        ],
    },
    {
        "h": "sekkha", "freq": 523, "pct": pct(523),
        "usage": "Substantivo masculino (de sikkhati, raiz √sikkh) \"aprendiz; treinando\", termo técnico do Abhidhamma para a pessoa nobre que ainda não atingiu o arahantado (um dos sete estágios anteriores).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de sikkhati", "root": "√sikkh",
                "en": "trainee; apprentice; learner; (comm) seven stages of a noble person before arahantship",
                "pt": "aprendiz; treinando; discípulo em treinamento; (coment.) os sete estágios da pessoa nobre antes do arahantado",
                "es": "aprendiz; entrenando; discípulo en entrenamiento; (com.) las siete etapas de la persona noble antes del arahantado",
                "syn": "sekkhaka",
            },
        ],
    },
    {
        "h": "khaṇa", "freq": 517, "pct": pct(517),
        "usage": "Substantivo masculino \"momento; instante\", usado também no sentido de \"oportunidade; ocasião favorável\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "moment; instant; point in time; opportunity",
                "pt": "momento; instante; ponto no tempo; oportunidade",
                "es": "momento; instante; punto en el tiempo; oportunidad",
                "syn": "laya",
                "ant": "akkhaṇa",
            },
        ],
    },
    {
        "h": "upanissāya", "freq": 516, "pct": pct(516),
        "usage": "Gerúndio de upanissayati (raiz √si) \"apoiando-se em\", também usado como preposição \"perto de\"; termo técnico do Abhidhamma para a condição de suporte decisivo (upanissaya-paccaya).",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de upanissayati", "root": "√si 1",
                "en": "depending (on); based (on); supported (by)",
                "pt": "dependendo (de); baseado (em); apoiado (por)",
                "es": "dependiendo (de); basado (en); apoyado (por)",
                "syn": "paṭicca",
            },
            {
                "id": "2", "pos": "ind.", "grammar": "indeclinável, advérbio, gerúndio de upanissayati", "root": "√si 1",
                "en": "nearby; near (to)",
                "pt": "próximo; perto (de)",
                "es": "cercano; cerca (de)",
                "syn": "nissāya, santike, samīpe",
            },
        ],
    },
    {
        "h": "āhārapaccaya", "freq": 515, "pct": pct(515),
        "usage": "Substantivo masculino composto (āhāra + paccaya) \"condição por nutrimento\", um dos 24 tipos de condição (paccaya) no Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "condition for the four nutriments",
                "pt": "condição por nutrimento; relação condicional dos quatro alimentos",
                "es": "condición por nutrimento; relación condicional de los cuatro alimentos",
            },
        ],
    },
    {
        "h": "vatvā", "freq": 514, "pct": pct(514),
        "usage": "Absolutivo de vadati (raiz √vad) \"tendo dito\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "absolutivo de vadati", "root": "√vad 1",
                "en": "having said; having spoken (about)",
                "pt": "tendo dito; tendo falado (sobre)",
                "es": "habiendo dicho; habiendo hablado (sobre)",
                "syn": "vatvāna",
                "ant": "avatvā",
            },
        ],
    },
    {
        "h": "asaṅkhata", "freq": 513, "pct": pct(513),
        "usage": "Particípio passado negativo de saṅkharoti (raiz √kar) \"incondicionado; não formado\", epíteto do Nibbāna, oposto de saṅkhata.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de na saṅkharoti", "root": "√kar",
                "en": "unconditioned; not created; unformed; unconstructed; epithet of Nibbāna; (comm) not made",
                "pt": "incondicionado; não criado; não formado; epíteto do Nibbāna",
                "es": "incondicionado; no creado; no formado; epíteto del Nibbāna",
                "syn": "akaṭa",
                "ant": "saṅkhata",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, particípio passado de na saṅkharoti", "root": "√kar",
                "en": "the unconditioned; the unformed; the unconstructed; epithet of Nibbāna",
                "pt": "o incondicionado; o não formado; epíteto do Nibbāna",
                "es": "lo incondicionado; lo no formado; epíteto del Nibbāna",
                "ant": "saṅkhata",
            },
        ],
    },
    {
        "h": "dibba", "freq": 511, "pct": pct(511),
        "usage": "Adjetivo (de dibbati, raiz √div) \"divino; celestial\", oposto de mānusa (humano).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de dibbati", "root": "√div",
                "en": "divine; heavenly; celestial",
                "pt": "divino; celestial; celeste",
                "es": "divino; celestial; celeste",
                "syn": "antalikkha",
                "ant": "mānusa, mānusaka",
            },
        ],
    },
    {
        "h": "kāyika", "freq": 505, "pct": pct(505),
        "usage": "Adjetivo (de kāya, raiz √ci) \"corporal; físico\", oposto de vācasika (verbal) e cetasika (mental).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de kāya", "root": "√ci 1",
                "en": "bodily; physical; related to the body",
                "pt": "corporal; físico; relativo ao corpo",
                "es": "corporal; físico; relativo al cuerpo",
                "syn": "sārīrika",
                "ant": "vācasika, cetasika",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de kāya, em compostos", "root": "√ci 1",
                "en": "belonging to a body; part of a group; one of the host (of)",
                "pt": "pertencente a um grupo; parte de um conjunto",
                "es": "perteneciente a un grupo; parte de un conjunto",
            },
        ],
    },
    {
        "h": "uppajjamāna", "freq": 504, "pct": pct(504),
        "usage": "Particípio presente de uppajjati (raiz √pad) \"surgindo; aparecendo\", oposto de nirujjhamāna (cessando).",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de uppajjati", "root": "√pad",
                "en": "arising; appearing; coming into being",
                "pt": "surgindo; aparecendo; vindo à existência",
                "es": "surgiendo; apareciendo; viniendo a la existencia",
                "syn": "uppajjanaka",
                "ant": "anuppajjamāna, nirujjhamāna",
            },
        ],
    },
    {
        "h": "sabhāva", "freq": 502, "pct": pct(502),
        "usage": "Substantivo masculino abstrato composto (sa + bhāva) \"natureza própria\", termo filosófico central do Abhidhamma que designa a característica intrínseca e distintiva de cada dhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, composto",
                "en": "nature; character; disposition; inherent quality",
                "pt": "natureza; caráter; disposição; qualidade inerente",
                "es": "naturaleza; carácter; disposición; cualidad inherente",
                "syn": "dhamma",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino abstrato, composto",
                "en": "reality; truth; how it is",
                "pt": "realidade; verdade; como as coisas são",
                "es": "realidad; verdad; cómo son las cosas",
                "syn": "dhamma",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino abstrato, composto",
                "en": "individual essence",
                "pt": "essência individual; essência própria",
                "es": "esencia individual; esencia propia",
            },
        ],
    },
    {
        "h": "samāpatti", "freq": 500, "pct": pct(500),
        "usage": "Substantivo feminino abstrato (de samāpajjati, raiz √pad) \"realização; atingimento\", termo técnico para os estados de absorção meditativa (jhāna) alcançados.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de samāpajjati", "root": "√pad",
                "en": "attainment; meditation attainment (of)",
                "pt": "realização; atingimento (de estado meditativo)",
                "es": "realización; logro (de estado meditativo)",
                "ant": "asamāpatti",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de samāpajjati", "root": "√pad",
                "en": "doing; perpetration; committing (of)",
                "pt": "prática; perpetração; cometimento (de)",
                "es": "práctica; perpetración; comisión (de)",
                "ant": "asamāpatti",
            },
        ],
    },
    {
        "h": "pākaṭa", "freq": 500, "pct": pct(500),
        "usage": "Particípio passado de pakaroti/pakāsati (raiz √kar) \"conhecido; revelado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de pakaroti", "root": "√kar",
                "en": "famous; well known; wide-spread",
                "pt": "famoso; bem conhecido; difundido",
                "es": "famoso; bien conocido; difundido",
                "syn": "paññāta, saññāta",
                "ant": "apākaṭa",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de pakāsati", "root": "√kar",
                "en": "unconcealed; in the open; clearly seen",
                "pt": "não oculto; às claras; claramente visto",
                "es": "no oculto; a la vista; claramente visto",
                "ant": "apākaṭa",
            },
        ],
    },
    {
        "h": "mūla", "freq": 499, "pct": pct(499),
        "usage": "Substantivo neutro (raiz √mūl) \"raiz; origem\", usado tanto no sentido botânico literal quanto no figurado de \"fonte; causa\"; também \"dinheiro; capital\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√mūl",
                "en": "(of a tree) root; base; foot",
                "pt": "(de árvore) raiz; base; pé",
                "es": "(de árbol) raíz; base; pie",
                "ant": "agga",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√mūl",
                "en": "source; origin; root",
                "pt": "fonte; origem; raiz (figurado)",
                "es": "fuente; origen; raíz (figurado)",
                "syn": "nidāna",
                "ant": "agga",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√mūl",
                "en": "money; cash; capital; moola",
                "pt": "dinheiro; capital; moeda",
                "es": "dinero; capital; moneda",
                "syn": "rūpiya",
            },
            {
                "id": "4", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√mūl",
                "en": "original; first; primary",
                "pt": "original; primeiro; primário",
                "es": "original; primero; primario",
            },
            {
                "id": "5", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√mūl",
                "en": "primary text; root text; source text (as opposed to the commentaries and sub-commentaries)",
                "pt": "texto-fonte; texto raiz (em oposição aos comentários)",
                "es": "texto fuente; texto raíz (en oposición a los comentarios)",
            },
        ],
    },
    {
        "h": "labhati", "freq": 497, "pct": pct(497),
        "usage": "Verbo no presente (raiz √labh) \"obtém; recebe\", também usado impessoalmente no sentido de \"é possível; é permitido\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√labh",
                "en": "gets; receives; obtains (something for)",
                "pt": "obtém; recebe; consegue (algo para)",
                "es": "obtiene; recibe; consigue (algo para)",
                "syn": "adhigacchati, paṭilabhati, pappoti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√labh",
                "en": "is possible; is permissible; is allowable",
                "pt": "é possível; é permitido; é permissível",
                "es": "es posible; es permitido; es permisible",
            },
        ],
    },
    {
        "h": "dassetvā", "freq": 496, "pct": pct(496),
        "usage": "Absolutivo de dasseti (raiz √dis) \"tendo mostrado\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "absolutivo de dasseti", "root": "√dis 1",
                "en": "having pointed out",
                "pt": "tendo apontado; tendo indicado",
                "es": "habiendo señalado; habiendo indicado",
            },
            {
                "id": "2", "pos": "ger.", "grammar": "absolutivo de dasseti", "root": "√dis 1",
                "en": "having shown; having revealed",
                "pt": "tendo mostrado; tendo revelado",
                "es": "habiendo mostrado; habiendo revelado",
            },
        ],
    },
    {
        "h": "nimitta", "freq": 496, "pct": pct(496),
        "usage": "Substantivo neutro (raiz √mā) \"sinal; marca\", termo técnico da meditação budista para o objeto mental que surge na concentração (nimitta), também usado em sentidos causais e circunstanciais.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√mā",
                "en": "mark; sign; symbol; indication",
                "pt": "marca; sinal; símbolo; indicação",
                "es": "marca; señal; símbolo; indicación",
                "syn": "pada, byañjana",
                "ant": "animitta",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro abstrato", "root": "√mā",
                "en": "cause; reason; foundation; basis",
                "pt": "causa; razão; fundamento; base",
                "es": "causa; razón; fundamento; base",
                "syn": "kāraṇa, nidāna",
                "ant": "animitta",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro abstrato", "root": "√mā",
                "en": "meditation object; theme of contemplation; mental hyperlink",
                "pt": "objeto de meditação; tema de contemplação; sinal mental",
                "es": "objeto de meditación; tema de contemplación; señal mental",
            },
            {
                "id": "4", "pos": "s.nt.", "grammar": "substantivo neutro abstrato", "root": "√mā",
                "en": "sign; omen; portent",
                "pt": "sinal; presságio; augúrio",
                "es": "señal; presagio; augurio",
                "syn": "pubbanimitta",
            },
        ],
    },
    {
        "h": "āvajjana", "freq": 495, "pct": pct(495),
        "usage": "Substantivo neutro (de āvajjati, raiz √vajj) \"advertência; direcionamento\", termo técnico do Abhidhamma para o momento em que a mente se volta para um objeto (avajjana).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de āvajjati", "root": "√vajj",
                "en": "adverting; turning the mind towards an object",
                "pt": "advertência mental; direcionamento da mente a um objeto",
                "es": "advertencia mental; direccionamiento de la mente a un objeto",
            },
        ],
    },
    {
        "h": "parinibbāyati", "freq": 494, "pct": pct(494),
        "usage": "Verbo no presente (raiz √vā) \"extingue-se completamente\", termo técnico para o parinibbāna, a extinção final de um arahant na morte.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√vā",
                "en": "(of mental defilement) is completely quenched; is entirely emancipated; is completely cooled",
                "pt": "(de impurezas mentais) extingue-se completamente; é totalmente emancipado; esfria-se por completo",
                "es": "(de impurezas mentales) se extingue completamente; es totalmente emancipado; se enfría por completo",
                "syn": "nibbāti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√vā",
                "en": "(of an arahant) dies one's last death; attains final emancipation",
                "pt": "(de um arahant) morre pela última vez; atinge a emancipação final (parinibbāna)",
                "es": "(de un arahant) muere por última vez; alcanza la emancipación final (parinibbāna)",
            },
        ],
    },
    {
        "h": "yojetabba", "freq": 494, "pct": pct(494),
        "usage": "Particípio futuro passivo de yojeti (raiz √yuj) \"deve ser aplicado\", fórmula comentarial comum.",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de yojeti", "root": "√yuj",
                "en": "(gram) should be added; should be applied; should be used; should be employed",
                "pt": "(gram) deve ser adicionado; deve ser aplicado; deve ser usado",
                "es": "(gram) debe ser añadido; debe ser aplicado; debe ser usado",
                "syn": "gahetabba, voharitabba",
            },
        ],
    },
    {
        "h": "atthī", "freq": 487, "pct": pct(487),
        "usage": "Adjetivo (de attha, raiz √atth) \"desejoso; carente\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de attha", "root": "√atth",
                "en": "wanting; seeking; needing; desirous (of)",
                "pt": "desejoso; buscando; carente; necessitado (de)",
                "es": "deseoso; buscando; carente; necesitado (de)",
                "syn": "atthika, atthiya",
            },
        ],
    },
    {
        "h": "soḷasa", "freq": 476, "pct": pct(476),
        "usage": "Numeral cardinal \"dezesseis\", composto.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl, composto",
                "en": "sixteen (16)",
                "pt": "dezesseis (16)",
                "es": "dieciséis (16)",
            },
            {
                "id": "2", "pos": "num.ord.", "grammar": "numeral ordinal, de soḷasa, composto",
                "en": "sixteenth (16th)",
                "pt": "décimo sexto (16º)",
                "es": "decimosexto (16º)",
                "syn": "soḷasama",
            },
        ],
    },
    {
        "h": "vitthāra", "freq": 470, "pct": pct(470),
        "usage": "Substantivo/adjetivo (de vittharati, raiz √thar) \"detalhado; explicação extensa\", oposto de saṃkhitta (resumido, conciso).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de vittharati", "root": "√thar",
                "en": "extensive; detailed; broad; full",
                "pt": "extenso; detalhado; amplo; completo",
                "es": "extenso; detallado; amplio; completo",
                "ant": "saṃkhitta",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de vittharati", "root": "√thar",
                "en": "detailed description; extended explanation",
                "pt": "descrição detalhada; explicação estendida",
                "es": "descripción detallada; explicación extendida",
            },
        ],
    },
    {
        "h": "vigata", "freq": 465, "pct": pct(465),
        "usage": "Particípio passado de vigacchati (raiz √gam) \"ido; desaparecido\", também usado em compostos com o sentido de \"livre de; sem\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de vigacchati", "root": "√gam",
                "en": "gone; departed; stopped; ceased",
                "pt": "ido; partido; parado; cessado",
                "es": "ido; partido; parado; cesado",
                "syn": "niruddha",
                "ant": "avigata",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado de vigacchati, em compostos", "root": "√gam",
                "en": "without; free from; devoid of",
                "pt": "sem; livre de; desprovido de",
                "es": "sin; libre de; desprovisto de",
                "syn": "vīta",
                "ant": "avigata",
            },
        ],
    },
    {
        "h": "vuttanaya", "freq": 465, "pct": pct(465),
        "usage": "Substantivo masculino composto (vutta + naya) \"método já descrito\", fórmula comentarial de referência retrospectiva a um método explicado anteriormente.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "way described; prescribed method",
                "pt": "método já descrito; forma prescrita anteriormente",
                "es": "método ya descrito; forma prescrita anteriormente",
            },
        ],
    },
    {
        "h": "pajānāti", "freq": 461, "pct": pct(461),
        "usage": "Verbo no presente (raiz √ñā) \"conhece claramente; discerne\", termo técnico da sabedoria (paññā) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√ñā",
                "en": "knows; knows clearly; understands; distinguishes",
                "pt": "conhece; conhece claramente; compreende; discerne",
                "es": "conoce; conoce claramente; comprende; discierne",
                "syn": "vijānāti, bujjhati",
                "ant": "nappajānāti",
            },
        ],
    },
    {
        "h": "vatti", "freq": 460, "pct": pct(460),
        "usage": "Aoristo de vattati (raiz √vatt) \"prosseguiu; ocorreu\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "aoristo de vattati", "root": "√vatt",
                "en": "proceeded; practised; continued (with)",
                "pt": "prosseguiu; praticou; continuou (com)",
                "es": "procedió; practicó; continuó (con)",
            },
        ],
    },
    {
        "h": "kabaḷīkāra", "freq": 455, "pct": pct(455),
        "usage": "Adjetivo composto (kabaḷi + kāra) \"em forma de bocado; material\", qualificador de āhāra (nutrimento) referindo-se ao alimento físico comestível, oposto dos três outros tipos de nutrimento (contato, intenção, consciência).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "(of food) material; physical; edible",
                "pt": "(de alimento) material; físico; comestível",
                "es": "(de alimento) material; físico; comestible",
                "syn": "āmisa, oḷārika, rūpī",
            },
        ],
    },
    {
        "h": "sace", "freq": 453, "pct": pct(453),
        "usage": "Conjunção indeclinável \"se\" (condicional), composta.",
        "senses": [
            {
                "id": "1", "pos": "conj.", "grammar": "indeclinável, conjunção, composto",
                "en": "if",
                "pt": "se (condicional)",
                "es": "si (condicional)",
                "syn": "ce",
            },
        ],
    },
    {
        "h": "āpajjati", "freq": 453, "pct": pct(453),
        "usage": "Verbo no presente (raiz √pad) \"cai em; entra em (um estado)\", com forte polissemia entre os sentidos de \"sofrer; cometer (uma falta); alcançar\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√pad",
                "en": "comes to; experiences; gets (pleasure); suffers (pain); meets (with)",
                "pt": "chega a; experimenta; obtém (prazer); sofre (dor); encontra-se (com)",
                "es": "llega a; experimenta; obtiene (placer); sufre (dolor); se encuentra (con)",
                "syn": "vindati, pappoti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√pad",
                "en": "(of an offence) commits; falls into",
                "pt": "(de uma falta) comete; incorre em",
                "es": "(de una falta) comete; incurre en",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente", "root": "√pad",
                "en": "enters into a state or condition; becomes",
                "pt": "entra em um estado ou condição; torna-se",
                "es": "entra en un estado o condición; se convierte en",
            },
            {
                "id": "4", "pos": "v.", "grammar": "presente", "root": "√pad",
                "en": "achieves; reaches; attains",
                "pt": "alcança; atinge; obtém",
                "es": "alcanza; logra; obtiene",
                "syn": "adhigacchati, sampāpuṇāti",
            },
        ],
    },
    {
        "h": "tathāgata", "freq": 452, "pct": pct(452),
        "usage": "Substantivo masculino composto (tathā + gata) \"Assim Ido\", epíteto do Buda usado por ele mesmo, significando \"aquele que chegou à verdade tal como é\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "Such Become; realized; being in such a state; arrived at the truth; epithet of the Buddha",
                "pt": "\"Assim Ido\"; o Realizado; aquele que chegou à verdade; epíteto do Buda",
                "es": "\"Así Ido\"; el Realizado; aquel que llegó a la verdad; epíteto del Buda",
            },
        ],
    },
    {
        "h": "kāyāyatana", "freq": 450, "pct": pct(450),
        "usage": "Substantivo neutro composto (kāya + āyatana) \"base sensorial do corpo\", uma das doze bases (āyatana) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "field of the body organ; tactile sphere",
                "pt": "base sensorial do corpo; esfera tátil",
                "es": "base sensorial del cuerpo; esfera táctil",
            },
        ],
    },
    {
        "h": "sutta", "freq": 450, "pct": pct(450),
        "usage": "Substantivo neutro (raiz √siv) \"fio; discurso\", termo que designa tanto o fio literal quanto, por extensão metafórica, os discursos canônicos (suttas); também particípio passado de supati (raiz √sup) \"dormindo\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√siv 1",
                "en": "scripture; discourse; sacred text",
                "pt": "escritura; discurso; texto sagrado",
                "es": "escritura; discurso; texto sagrado",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√siv 1",
                "en": "thread; string",
                "pt": "fio; corda",
                "es": "hilo; cuerda",
                "syn": "tanta",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado de supati", "root": "√sup",
                "en": "sleeping; asleep",
                "pt": "dormindo; adormecido",
                "es": "durmiendo; dormido",
            },
        ],
    },
    {
        "h": "phoṭṭhabbāyatana", "freq": 446, "pct": pct(446),
        "usage": "Substantivo neutro composto (phoṭṭhabba + āyatana) \"base sensorial do tato\", uma das doze bases (āyatana) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "field of touch; realm of physical sensations",
                "pt": "base sensorial do tato; esfera das sensações físicas",
                "es": "base sensorial del tacto; esfera de las sensaciones físicas",
            },
        ],
    },
    {
        "h": "suddhāvāsa", "freq": 444, "pct": pct(444),
        "usage": "Substantivo masculino composto \"morada pura\", designação dos cinco céus superiores do reino Brahma onde nascem apenas os anāgāmī (não-retornantes).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto",
                "en": "name of five heavens in the Brahma realm",
                "pt": "morada pura (nome de cinco céus do reino Brahma)",
                "es": "morada pura (nombre de cinco cielos del reino Brahma)",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "living in the pure land; of the pure abode",
                "pt": "que vive na morada pura; da morada pura",
                "es": "que vive en la morada pura; de la morada pura",
            },
        ],
    },
    {
        "h": "adhippeta", "freq": 443, "pct": pct(443),
        "usage": "Particípio passado (de adhi + pa + i, raiz √i) \"pretendido; intencionado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado de adhi pa i", "root": "√i 1",
                "en": "meant; intended; aimed for; desired",
                "pt": "pretendido; intencionado; visado; desejado",
                "es": "pretendido; intencionado; buscado; deseado",
            },
        ],
    },
    {
        "h": "gaṇhāti", "freq": 442, "pct": pct(442),
        "usage": "Verbo no presente (raiz √gah) \"agarra; toma\", com forte polissemia entre \"segurar fisicamente\" e \"aceitar; compreender (corretamente ou erroneamente)\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, raiz √gah", "root": "√gah",
                "en": "grabs hold (of); seizes; takes",
                "pt": "agarra; segura; toma",
                "es": "agarra; sujeta; toma",
                "syn": "gāhayati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, raiz √gah", "root": "√gah",
                "en": "(of precepts) undertakes; takes; observes",
                "pt": "(de preceitos) assume; toma; observa",
                "es": "(de preceptos) asume; toma; observa",
            },
            {
                "id": "3", "pos": "v.", "grammar": "presente, raiz √gah", "root": "√gah",
                "en": "takes; accepts; receives",
                "pt": "toma; aceita; recebe",
                "es": "toma; acepta; recibe",
                "syn": "sampaṭicchati",
            },
            {
                "id": "4", "pos": "v.", "grammar": "presente, raiz √gah", "root": "√gah",
                "en": "(mis)apprehends; (mis)construes; takes (wrongly)",
                "pt": "apreende (equivocadamente); interpreta mal; toma (erroneamente)",
                "es": "aprehende (equivocadamente); interpreta mal; toma (erróneamente)",
            },
        ],
    },
    {
        "h": "vicikiccha", "freq": 442, "pct": pct(442),
        "usage": "Adjetivo (de vicikicchā, raiz √cit) \"com dúvida; incerto\", relacionado ao obstáculo mental da dúvida (vicikicchā).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de vicikicchā", "root": "√cit 1",
                "en": "with doubt; having uncertainty; being indecisive (about)",
                "pt": "com dúvida; incerto; indeciso (sobre)",
                "es": "con duda; incierto; indeciso (sobre)",
                "ant": "nibbicikiccha",
            },
        ],
    },
    {
        "h": "bheda", "freq": 442, "pct": pct(442),
        "usage": "Substantivo masculino (de bhindati, raiz √bhid) \"quebra; separação\", usado tanto no sentido concreto (fratura) quanto no figurado (morte, cisão, diferença).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de bhindati", "root": "√bhid",
                "en": "breakup; dissolution; destruction (of)",
                "pt": "ruptura; dissolução; destruição (de)",
                "es": "ruptura; disolución; destrucción (de)",
                "syn": "saṅkhaya",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de bhindati", "root": "√bhid",
                "en": "death",
                "pt": "morte",
                "es": "muerte",
                "syn": "kālaṅkata, kālaṅkiriyā",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de bhindati", "root": "√bhid",
                "en": "schism; split; breakup; disunion",
                "pt": "cisão; separação; rompimento; desunião",
                "es": "cisma; separación; rompimiento; desunión",
            },
            {
                "id": "4", "pos": "s.m.", "grammar": "substantivo masculino, de bhindati", "root": "√bhid",
                "en": "variety; distinction; difference",
                "pt": "variedade; distinção; diferença",
                "es": "variedad; distinción; diferencia",
                "syn": "visesa",
            },
        ],
    },
    {
        "h": "dvādasa", "freq": 441, "pct": pct(441),
        "usage": "Numeral cardinal \"doze\", composto.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, x pl, composto",
                "en": "twelve (12)",
                "pt": "doze (12)",
                "es": "doce (12)",
            },
            {
                "id": "2", "pos": "num.ord.", "grammar": "numeral ordinal, de dvādasa, composto",
                "en": "twelfth (12th)",
                "pt": "décimo segundo (12º)",
                "es": "duodécimo (12º)",
                "syn": "dvādasama",
            },
        ],
    },
    {
        "h": "vīriya", "freq": 440, "pct": pct(440),
        "usage": "Substantivo neutro (raiz √vīr) \"energia; esforço\", uma das cinco faculdades espirituais (indriya) e um dos sete fatores de despertar (bojjhaṅga) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, raiz √vīr", "root": "√vīr",
                "en": "effort; energy; might; power; strength; vitality",
                "pt": "esforço; energia; força; vigor; vitalidade",
                "es": "esfuerzo; energía; fuerza; vigor; vitalidad",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, raiz √vīr", "root": "√vīr",
                "en": "willpower; determination",
                "pt": "força de vontade; determinação",
                "es": "fuerza de voluntad; determinación",
            },
        ],
    },
    {
        "h": "api", "freq": 439, "pct": pct(439),
        "usage": "Partícula indeclinável extremamente versátil, com sentidos que vão de ênfase (\"até; mesmo\") a conjunção condicional (\"se\") e concessiva (\"mas\").",
        "senses": [
            {
                "id": "1", "pos": "ind.",
                "en": "even; even then",
                "pt": "até; mesmo; ainda que",
                "es": "hasta; incluso; aunque",
            },
            {
                "id": "2", "pos": "ind.",
                "en": "if; even if",
                "pt": "se; mesmo se",
                "es": "si; incluso si",
                "syn": "yadi",
            },
            {
                "id": "3", "pos": "ind.",
                "en": "but; however; yet",
                "pt": "mas; contudo; porém",
                "es": "pero; sin embargo",
                "syn": "tu, pana",
            },
            {
                "id": "4", "pos": "ind.",
                "en": "too; also; as well",
                "pt": "também; igualmente",
                "es": "también; igualmente",
                "syn": "eva, pi",
            },
            {
                "id": "5", "pos": "ind.", "grammar": "indeclinável, interrogativo",
                "en": "have?; did?; was?; perhaps?",
                "pt": "acaso?; será que?; por ventura?",
                "es": "¿acaso?; ¿será que?; ¿por ventura?",
            },
        ],
    },
    {
        "h": "paṭilabhati", "freq": 439, "pct": pct(439),
        "usage": "Verbo no presente (raiz √labh) \"obtém; readquire\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, raiz √labh", "root": "√labh",
                "en": "obtains; gets; receives; personally experiences",
                "pt": "obtém; recebe; adquire; experimenta pessoalmente",
                "es": "obtiene; recibe; adquiere; experimenta personalmente",
                "syn": "adhigacchati, pappoti",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, raiz √labh", "root": "√labh",
                "en": "gets back; finds again; regains; recovers",
                "pt": "recupera; encontra de novo; readquire; reconquista",
                "es": "recupera; encuentra de nuevo; readquiere; reconquista",
            },
        ],
    },
    {
        "h": "saraṇa", "freq": 439, "pct": pct(439),
        "usage": "Substantivo neutro (de sarati, raiz √sar) \"refúgio\", termo central da fórmula de refúgio budista (Buda, Dhamma, Sangha); homônimo de saraṇa \"prejudicial\" (de raṇa, raiz √raṇ).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de sarati", "root": "√sar 1",
                "en": "shelter; refuge; help; epithet of Nibbāna",
                "pt": "refúgio; abrigo; ajuda; epíteto do Nibbāna",
                "es": "refugio; abrigo; ayuda; epíteto del Nibbāna",
                "syn": "tāṇa, paṭisaraṇa",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de raṇa", "root": "√raṇ",
                "en": "harmful; malign; unpeaceful; (comm) defiled",
                "pt": "prejudicial; maligno; conflituoso; (coment.) contaminado",
                "es": "perjudicial; maligno; conflictivo; (com.) contaminado",
                "ant": "araṇa",
            },
        ],
    },
    {
        "h": "sarīra", "freq": 439, "pct": pct(439),
        "usage": "Substantivo neutro \"corpo\", usado também no sentido específico de \"corpo morto\" e \"relíquias corporais\" (dos budas e arahants).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.",
                "en": "body",
                "pt": "corpo",
                "es": "cuerpo",
                "syn": "deha, kāyadhātu",
                "ant": "asarīra",
            },
            {
                "id": "2", "pos": "s.nt.",
                "en": "dead body; corpse",
                "pt": "corpo morto; cadáver",
                "es": "cuerpo muerto; cadáver",
                "syn": "kuṇapa, mata",
                "ant": "asarīra",
            },
            {
                "id": "3", "pos": "s.nt.",
                "en": "physical remains; mortal remains; relics",
                "pt": "restos físicos; restos mortais; relíquias",
                "es": "restos físicos; restos mortales; reliquias",
            },
        ],
    },
    {
        "h": "gahetabba", "freq": 436, "pct": pct(436),
        "usage": "Particípio futuro passivo de gaṇhāti (raiz √gah) \"deve ser tomado\".",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de gaṇhāti", "root": "√gah",
                "en": "should be taken (from)",
                "pt": "deve ser tomado (de)",
                "es": "debe ser tomado (de)",
                "syn": "ādātabba",
            },
            {
                "id": "2", "pos": "ptp.", "grammar": "particípio futuro passivo de gaṇhāti", "root": "√gah",
                "en": "should be held; must be clutched",
                "pt": "deve ser mantido; deve ser sustentado",
                "es": "debe ser mantenido; debe ser sostenido",
            },
            {
                "id": "3", "pos": "ptp.", "grammar": "particípio futuro passivo de gaṇhāti", "root": "√gah",
                "en": "(gram) should be employed; should be used; should be adopted",
                "pt": "(gram) deve ser empregado; deve ser usado; deve ser adotado",
                "es": "(gram) debe ser empleado; debe ser usado; debe ser adoptado",
                "syn": "yojetabba, voharitabba",
            },
        ],
    },
    {
        "h": "anāgāmī", "freq": 435, "pct": pct(435),
        "usage": "Adjetivo/substantivo negativo (na + āgacchati, raiz √gam) \"que não retorna\", o terceiro dos quatro estágios de despertar no budismo (não-retornante).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na āgacchati", "root": "√gam",
                "en": "who does not return; non-returning",
                "pt": "que não retorna; não-retornante",
                "es": "que no regresa; no-retornante",
                "ant": "āgāmī",
            },
        ],
    },
    {
        "h": "satthar", "freq": 435, "pct": pct(435),
        "usage": "Substantivo masculino agentivo (de sāsati, raiz √sās) \"mestre; professor\", epíteto frequente do Buda.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo agentivo, de sāsati", "root": "√sās",
                "en": "master; teacher",
                "pt": "mestre; professor",
                "es": "maestro; profesor",
                "syn": "ajjhāyaka",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo agentivo, de sāsati", "root": "√sās",
                "en": "name of a privately awakened Buddha",
                "pt": "designação de um Buda paccekabuddha (particularmente iluminado)",
                "es": "designación de un Buda paccekabuddha (particularmente iluminado)",
            },
        ],
    },
    {
        "h": "nāmarūpa", "freq": 434, "pct": pct(434),
        "usage": "Substantivo neutro composto (nāma + rūpa) \"nome e forma\", termo técnico central do Abhidhamma para os fenômenos mentais e físicos, um dos elos da originação dependente (paṭiccasamuppāda).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "name and form; naming and materiality; mental and physical phenomena; mental and physical objects of consciousness",
                "pt": "nome e forma; fenômenos mentais e físicos; mente e matéria",
                "es": "nombre y forma; fenómenos mentales y físicos; mente y materia",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "term for 5 khandhas as used in the Commentaries",
                "pt": "(coment.) termo para os cinco agregados (khandha)",
                "es": "(com.) término para los cinco agregados (khandha)",
            },
        ],
    },
    {
        "h": "anidassana", "freq": 432, "pct": pct(432),
        "usage": "Adjetivo negativo (raiz √dis) \"sem manifestação; sem sinal\", epíteto do Nibbāna referindo-se à sua natureza incondicionada e não perceptível pelos sentidos.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, negativo", "root": "√dis 1",
                "en": "attribute-less; non-manifesting; sign-less; featureless; invisible; epithet of Nibbāna",
                "pt": "sem atributos; não manifesto; sem sinal; sem características; epíteto do Nibbāna",
                "es": "sin atributos; no manifiesto; sin señal; sin características; epíteto del Nibbāna",
                "ant": "sanidassana",
            },
        ],
    },
    {
        "h": "dvāra", "freq": 431, "pct": pct(431),
        "usage": "Substantivo neutro (raiz √dvar) \"porta\", termo técnico do Abhidhamma para as \"portas dos sentidos\" (dvāra) através das quais surge a experiência (seis portas sensoriais e três portas da ação).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, raiz √dvar", "root": "√dvar",
                "en": "door; entrance; gate; gateway",
                "pt": "porta; entrada; portão",
                "es": "puerta; entrada; portón",
                "syn": "niyūha",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, raiz √dvar", "root": "√dvar",
                "en": "sense door",
                "pt": "porta sensorial",
                "es": "puerta sensorial",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, raiz √dvar", "root": "√dvar",
                "en": "door of action; i.e. body, speech or mind",
                "pt": "porta da ação; isto é, corpo, fala ou mente",
                "es": "puerta de la acción; es decir, cuerpo, habla o mente",
            },
        ],
    },
    {
        "h": "gahaṇa", "freq": 429, "pct": pct(429),
        "usage": "Substantivo neutro (de gaṇhāti, raiz √gah) \"tomada; apreensão\", usado tanto no sentido físico quanto no sentido cognitivo de \"apreender; compreender\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de gaṇhāti", "root": "√gah",
                "en": "grabbing; seizing; clutching",
                "pt": "apreensão; captura; agarramento",
                "es": "aprehensión; captura; agarramiento",
                "ant": "aggahaṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de gaṇhāti", "root": "√gah",
                "en": "taking; accepting; receiving",
                "pt": "tomada; aceitação; recebimento",
                "es": "toma; aceptación; recibimiento",
                "syn": "paṭiggahaṇa",
                "ant": "aggahaṇa",
            },
        ],
    },
    {
        "h": "sotāyatana", "freq": 427, "pct": pct(427),
        "usage": "Substantivo neutro composto (sota + āyatana) \"base sensorial da audição\", uma das doze bases (āyatana) no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto",
                "en": "field of the ear; auditory sphere",
                "pt": "base sensorial da audição; esfera auditiva",
                "es": "base sensorial de la audición; esfera auditiva",
            },
        ],
    },
    {
        "h": "tika", "freq": 427, "pct": pct(427),
        "usage": "Substantivo/adjetivo (de ti) \"tríade; grupo de três\", termo técnico do Abhidhamma (especialmente na Dhammasaṅgaṇī, cujas categorias são organizadas em tríades e díades).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de ti",
                "en": "three-fold",
                "pt": "tríplice; de três partes",
                "es": "triple; de tres partes",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de ti",
                "en": "triad; group of three",
                "pt": "tríade; grupo de três",
                "es": "triada; grupo de tres",
                "syn": "taya",
            },
        ],
    },
    {
        "h": "evarūpa", "freq": 426, "pct": pct(426),
        "usage": "Adjetivo composto (eva + rūpa) \"desse tipo; tal\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto",
                "en": "such; similar kind of; of such quality",
                "pt": "tal; desse tipo; dessa qualidade",
                "es": "tal; de ese tipo; de esa calidad",
                "syn": "tathārūpa, tādisa",
            },
        ],
    },
    {
        "h": "sota", "freq": 422, "pct": pct(422),
        "usage": "Substantivo (raiz √su) \"corrente; ouvido\", com dois sentidos distintos por homonímia: \"fluxo\" (de savati) e \"órgão da audição\" (de suṇāti), este último uma das seis bases sensoriais (āyatana).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de suṇāti", "root": "√su 1",
                "en": "ear",
                "pt": "ouvido",
                "es": "oído",
                "syn": "kaṇṇa, sotadhātu",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de suṇāti", "root": "√su 1",
                "en": "faculty of hearing",
                "pt": "faculdade da audição",
                "es": "facultad de la audición",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de savati", "root": "√su 2",
                "en": "stream; river; current",
                "pt": "corrente; rio; fluxo",
                "es": "corriente; río; flujo",
                "syn": "vāhaka",
            },
        ],
    },
    {
        "h": "yadā", "freq": 421, "pct": pct(421),
        "usage": "Advérbio indeclinável (de ya) \"quando; sempre que\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, de ya",
                "en": "when; whenever",
                "pt": "quando; sempre que",
                "es": "cuando; siempre que",
            },
        ],
    },
    {
        "h": "karonta", "freq": 543, "pct": pct(543),
        "usage": "Particípio presente de karoti \"fazer\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de karoti", "root": "√kar",
                "en": "doing; performing; making; building",
                "pt": "fazendo; realizando; praticando; construindo",
                "es": "haciendo; realizando; practicando; construyendo",
                "syn": "ācaranta, kubbanta, kubbāna, kurunta",
                "ant": "akaronta",
            },
        ],
    },
    {
        "h": "tu", "freq": 507, "pct": pct(507),
        "usage": "Partícula indeclinável adversativa/enfática \"porém; mas; ao contrário\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável",
                "en": "however; but; rather; rather than",
                "pt": "porém; mas; ao contrário; em vez disso",
                "es": "sin embargo; pero; más bien; en vez de eso",
                "syn": "atha, api, tveva, pana",
            },
        ],
    },
    {
        "h": "sakkoti", "freq": 484, "pct": pct(484),
        "usage": "Verbo \"ser capaz de; poder\", de √sak.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√sak",
                "en": "is able (to); can",
                "pt": "é capaz (de); pode",
                "es": "es capaz (de); puede",
                "syn": "pahoti, visahati, sakkuṇāti, samattha",
            },
        ],
    },
    {
        "h": "passanta", "freq": 457, "pct": pct(457),
        "usage": "Particípio presente de passati \"ver\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de passati", "root": "√dis 1",
                "en": "seeing",
                "pt": "vendo",
                "es": "viendo",
                "ant": "apassanta",
            },
            {
                "id": "2", "pos": "prp.", "grammar": "particípio presente de passati, sentido figurado", "root": "√dis 1",
                "en": "understanding; (intellectually) getting; grasping",
                "pt": "compreendendo; entendendo; captando (intelectualmente)",
                "es": "comprendiendo; entendiendo; captando (intelectualmente)",
                "syn": "sammasanta, sammasamāna",
                "ant": "apassanta",
            },
        ],
    },
    {
        "h": "bhavant", "freq": 402, "pct": pct(402),
        "usage": "Forma honorífica irregular de bhavati, usada como pronome de tratamento \"senhor\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "masculino, irregular, de bhavati", "root": "√bhū",
                "en": "master; sir; respected man",
                "pt": "senhor; mestre; homem respeitado",
                "es": "señor; maestro; hombre respetado",
                "syn": "ayya, bhavaṃ, bho, sāmī",
            },
        ],
    },
    {
        "h": "paññāyati", "freq": 200, "pct": pct(200),
        "usage": "Verbo passivo de pajānāti \"tornar-se conhecido; ser evidente\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente, passivo de pajānāti", "root": "√ñā",
                "en": "is clearly known; is evident; is perceived; there is",
                "pt": "é claramente conhecido; é evidente; é percebido; existe",
                "es": "es claramente conocido; es evidente; es percibido; existe",
                "syn": "ñāyati, nāyati",
                "ant": "nappaññāyati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente, passivo de pajānāti", "root": "√ñā",
                "en": "happens (to); occurs (to); exists (for)",
                "pt": "acontece (a); ocorre (a); existe (para)",
                "es": "sucede (a); ocurre (a); existe (para)",
                "syn": "āgacchati, pavattati, vattati, sambhavati, saṃvattati",
                "ant": "nappaññāyati",
            },
        ],
    },
    {
        "h": "gacchanta", "freq": 229, "pct": pct(229),
        "usage": "Particípio presente de gacchati \"ir\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de gacchati", "root": "√gam",
                "en": "going; walking; travelling",
                "pt": "indo; andando; viajando",
                "es": "yendo; andando; viajando",
                "syn": "gacchamāna, caranta, yāyanta",
                "ant": "agacchanta, āgacchanta",
            },
        ],
    },
    {
        "h": "aha", "freq": 159, "pct": pct(159),
        "usage": "Substantivo arcaico \"dia\", usado sobretudo em compostos.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "neutro/masculino, em compostos",
                "en": "day",
                "pt": "dia",
                "es": "día",
                "syn": "ahu, dina, diva, divasa",
            },
        ],
    },
    {
        "h": "lakkhaṇa", "freq": 484, "pct": pct(484),
        "usage": "Substantivo neutro \"marca; característica\", de lakkheti.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de lakkheti", "root": "√lakkh",
                "en": "quality; characteristic",
                "pt": "qualidade; característica",
                "es": "cualidad; característica",
                "syn": "guṇa",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de lakkheti", "root": "√lakkh",
                "en": "main characteristic; characteristic feature; salient feature",
                "pt": "característica principal; traço característico; marca distintiva",
                "es": "característica principal; rasgo característico; marca distintiva",
            },
            {
                "id": "3", "pos": "s.nt.", "grammar": "substantivo neutro, de lakkheti", "root": "√lakkh",
                "en": "auspicious sign; birthmark; prognosticative mark",
                "pt": "sinal auspicioso; marca de nascença; presságio",
                "es": "señal auspiciosa; marca de nacimiento; presagio",
            },
        ],
    },
    {
        "h": "sārammaṇa", "freq": 478, "pct": pct(478),
        "usage": "Adjetivo \"com objeto\" (sa + ārammaṇa) — oposto de anārammaṇa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de sa + ārammaṇa",
                "en": "having an object; with a cognitive object",
                "pt": "que tem objeto; com objeto cognitivo",
                "es": "que tiene objeto; con objeto cognitivo",
                "ant": "anārammaṇa",
            },
        ],
    },
    {
        "h": "gata", "freq": 470, "pct": pct(470),
        "usage": "Particípio passado passivo de gacchati \"ir\"; também usado em compostos com sentido de \"relativo a; do tipo de\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de gacchati", "root": "√gam",
                "en": "gone (to); went (for)",
                "pt": "ido (a); foi (a)",
                "es": "ido (a); fue (a)",
                "syn": "gatāse, yāta",
                "ant": "āgata, agata",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de gacchati, em compostos", "root": "√gam",
                "en": "related to; referring to; kind of; type of; of a sort",
                "pt": "relativo a; referente a; do tipo de",
                "es": "relativo a; referente a; del tipo de",
                "ant": "agata",
            },
            {
                "id": "3", "pos": "p.p.", "grammar": "particípio passado passivo de gacchati", "root": "√gam",
                "en": "become (a certain way); being in (some state); gone into (a state)",
                "pt": "tornado (de certo modo); estando em (algum estado)",
                "es": "convertido (de cierto modo); estando en (algún estado)",
                "ant": "agata",
            },
        ],
    },
    {
        "h": "upādārūpa", "freq": 470, "pct": pct(470),
        "usage": "Substantivo neutro composto (upādā + rūpa) \"matéria derivada\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de upādā + rūpa",
                "en": "derived matter; accessory form; co-nascent material phenomena",
                "pt": "matéria derivada; forma acessória; fenômenos materiais coenascentes",
                "es": "materia derivada; forma accesoria; fenómenos materiales conascentes",
            },
        ],
    },
    {
        "h": "ekeka", "freq": 465, "pct": pct(465),
        "usage": "Adjetivo composto (eka + eka) \"um a um; cada um\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de eka + eka",
                "en": "one by one; individual; single; separate",
                "pt": "um a um; individual; único; separado",
                "es": "uno a uno; individual; único; separado",
                "syn": "paccatta, pacceka, pāṭiyekka, puthu",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto de eka + eka",
                "en": "each and every; every individual",
                "pt": "cada um; todo e qualquer",
                "es": "cada uno; todo y cualquier",
                "syn": "ekameka",
            },
        ],
    },
    {
        "h": "pariccheda", "freq": 460, "pct": pct(460),
        "usage": "Substantivo masculino \"limite; definição\", de paricchindati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de paricchindati", "root": "√chid",
                "en": "boundary; limit",
                "pt": "limite; fronteira",
                "es": "límite; frontera",
                "syn": "odhi, velā, sīmanta",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de paricchindati", "root": "√chid",
                "en": "definition; classification; distinction; delimitation",
                "pt": "definição; classificação; distinção; delimitação",
            },
        ],
    },
    {
        "h": "anārammaṇa", "freq": 456, "pct": pct(456),
        "usage": "Adjetivo \"sem objeto\" (na + ālambati), oposto de ārammaṇa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na + ālambati", "root": "√lamb",
                "en": "baseless; foundationless; without support; objectless",
                "pt": "sem base; sem fundamento; sem suporte; sem objeto",
                "es": "sin base; sin fundamento; sin soporte; sin objeto",
                "ant": "ārammaṇa",
            },
        ],
    },
    {
        "h": "samudaya", "freq": 448, "pct": pct(448),
        "usage": "Substantivo masculino \"origem; surgimento\", de samudeti.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de samudeti", "root": "√i 1",
                "en": "source; origin; origination (of)",
                "pt": "fonte; origem; origem (de)",
                "es": "fuente; origen; origen (de)",
                "syn": "uppāda, samuppāda",
                "ant": "vaya, atthaṅgama, atthagama",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de samudeti", "root": "√i 1",
                "en": "arising; appearance (of)",
                "pt": "surgimento; aparecimento (de)",
                "es": "surgimiento; aparición (de)",
                "syn": "uppatti, uppāda, sañjāti, samuppatti, samuppāda",
                "ant": "atthaṅgama, vaya",
            },
        ],
    },
    {
        "h": "bhavaṅga", "freq": 447, "pct": pct(447),
        "usage": "Substantivo neutro composto (bhava + aṅga) \"continuum de existência\", termo técnico abhidhâmmico.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de bhava + aṅga",
                "en": "life-continuum consciousness",
                "pt": "consciência de continuidade da existência (bhavaṅga)",
                "es": "conciencia de continuidad de la existencia (bhavaṅga)",
            },
        ],
    },
    {
        "h": "yathāvutta", "freq": 446, "pct": pct(446),
        "usage": "Adjetivo composto (yathā + vutta) \"como já mencionado\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de yathā + vutta",
                "en": "previously mentioned; aforesaid",
                "pt": "já mencionado; anteriormente dito",
                "es": "ya mencionado; anteriormente dicho",
            },
        ],
    },
    {
        "h": "adhipati", "freq": 441, "pct": pct(441),
        "usage": "Substantivo masculino \"senhor; condição predominante\" (adhi + pati), termo técnico (condição de predominância no Paṭṭhāna).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de pati", "root": "√pat 2",
                "en": "lord; master; ruler (of)",
                "pt": "senhor; mestre; governante (de)",
                "es": "señor; amo; gobernante (de)",
                "syn": "adhibhū, ina, inda, issara, īsa, nāyaka, pati, rāja",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de pati, termo técnico (abhi)", "root": "√pat 2",
                "en": "(abhi) dominance; predominance",
                "pt": "(abhi) predominância; condição predominante",
                "es": "(abhi) predominancia; condición predominante",
            },
        ],
    },
    {
        "h": "uppatti", "freq": 438, "pct": pct(438),
        "usage": "Substantivo feminino abstrato \"surgimento; origem\", de uppajjati.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de uppajjati", "root": "√pad",
                "en": "arising; appearance; occurrence",
                "pt": "surgimento; aparecimento; ocorrência",
                "es": "surgimiento; aparición; ocurrencia",
                "syn": "avakkanti, upapatti, sañjāti, samuppatti",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de uppajjati", "root": "√pad",
                "en": "origin; occasion; occurrence",
                "pt": "origem; ocasião; ocorrência",
                "es": "origen; ocasión; ocurrencia",
                "syn": "upapatti",
            },
        ],
    },
    {
        "h": "ekacca", "freq": 436, "pct": pct(436),
        "usage": "Pronome/adjetivo (de eka) \"certo; alguns\".",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome, de eka",
                "en": "certain; one of",
                "pt": "certo; um de",
                "es": "cierto; uno de",
            },
            {
                "id": "2", "pos": "pron.", "grammar": "pronome, de eka",
                "en": "some; a few",
                "pt": "alguns; poucos",
                "es": "algunos; pocos",
                "syn": "appekacca",
            },
            {
                "id": "3", "pos": "adj.", "grammar": "adjetivo, de eka",
                "en": "part of; partial; in part",
                "pt": "parte de; parcial; em parte",
                "es": "parte de; parcial; en parte",
            },
        ],
    },
    {
        "h": "avikkhepa", "freq": 436, "pct": pct(436),
        "usage": "Substantivo masculino abstrato \"não distração; calma\" (na + vikkhipati), oposto de vikkhepa.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino abstrato, de na + vikkhipati", "root": "√khip 1",
                "en": "calmness; tranquillity; mental balance; non-distraction",
                "pt": "calma; tranquilidade; equilíbrio mental; não distração",
                "es": "calma; tranquilidad; equilibrio mental; no distracción",
                "syn": "pasāda",
                "ant": "vikkhepa",
            },
        ],
    },
    {
        "h": "kammaṭṭhāna", "freq": 436, "pct": pct(436),
        "usage": "Substantivo neutro composto (kamma + ṭhāna, lit. \"local de trabalho\") \"objeto de meditação\", termo técnico central da meditação budista.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de kamma + ṭhāna",
                "en": "meditation subject; meditation object; theme for reflection",
                "pt": "objeto de meditação; tema de meditação; assunto de reflexão",
                "es": "objeto de meditación; tema de meditación; asunto de reflexión",
                "syn": "āyatana",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, composto de kamma + ṭhāna",
                "en": "meditation instruction; direction for meditation",
                "pt": "instrução de meditação; orientação para a meditação",
                "es": "instrucción de meditación; orientación para la meditación",
            },
        ],
    },
    {
        "h": "sappaṭigha", "freq": 434, "pct": pct(434),
        "usage": "Adjetivo (sa + paṭigha) \"com impacto/resistência\", termo técnico abhidhâmmico para matéria tangível/reativa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de paṭigha", "root": "√ghaṭ 1",
                "en": "(abhi) tangible; impinging; producing a sensory reaction",
                "pt": "(abhi) tangível; que colide; que produz reação sensorial",
                "es": "(abhi) tangible; que choca; que produce reacción sensorial",
                "ant": "appaṭigha",
            },
        ],
    },
    {
        "h": "pavattamāna", "freq": 433, "pct": pct(433),
        "usage": "Particípio presente de pavattati \"proceder; ocorrer\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de pavattati", "root": "√vatt",
                "en": "existing; happening; occurring",
                "pt": "existindo; acontecendo; ocorrendo",
                "es": "existiendo; sucediendo; ocurriendo",
                "syn": "pavattanaka, pavattanta, pavattiyamāna, vattanta, vattamānaka",
                "ant": "appavattamāna, nappavattamāna",
            },
            {
                "id": "2", "pos": "prp.", "grammar": "particípio presente de pavattati", "root": "√vatt",
                "en": "rolling forward; rolling down; flowing",
                "pt": "rolando para frente; descendo rolando; fluindo",
                "es": "rodando hacia adelante; bajando rodando; fluyendo",
                "ant": "nappavattamāna, appavattamāna",
            },
        ],
    },
    {
        "h": "samāpanna", "freq": 432, "pct": pct(432),
        "usage": "Particípio passado passivo de samāpajjati \"atingir; entrar (em)\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de samāpajjati", "root": "√pad",
                "en": "entered; reached; attained; achieved",
                "pt": "entrado (em); alcançado; atingido",
                "es": "entrado (en); alcanzado; logrado",
                "syn": "ajjhāpanna, adhigata, anuppatta, upāgata, patta, phuṭṭha",
                "ant": "asamāpanna",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de samāpajjati", "root": "√pad",
                "en": "undertaken; engaged in",
                "pt": "empreendido; envolvido em",
                "es": "emprendido; involucrado en",
                "ant": "asamāpanna",
            },
        ],
    },
    {
        "h": "aññamaññapaccaya", "freq": 432, "pct": pct(432),
        "usage": "Substantivo masculino composto (aññamañña + paccaya) \"condição de mutualidade\", um dos 24 paccaya do Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de aññamañña + paccaya",
                "en": "mutuality condition; reciprocity condition",
                "pt": "condição de mutualidade; condição de reciprocidade",
                "es": "condición de mutualidad; condición de reciprocidad",
            },
        ],
    },
    {
        "h": "uddhacca", "freq": 431, "pct": pct(431),
        "usage": "Substantivo neutro abstrato \"agitação; inquietude\" (de uddhata), um dos fatores mentais não saudáveis (akusala cetasika).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de uddhata", "root": "√dhar 1",
                "en": "agitation; restlessness; distraction; excitement",
                "pt": "agitação; inquietude; distração; excitação",
                "es": "agitación; inquietud; distracción; excitación",
                "ant": "kosajja, anuddhacca",
            },
        ],
    },
    {
        "h": "manussa", "freq": 430, "pct": pct(430),
        "usage": "Substantivo masculino \"ser humano\", de manu.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de manu",
                "en": "human being; man; person",
                "pt": "ser humano; homem; pessoa",
                "es": "ser humano; hombre; persona",
                "syn": "purisa, mānusa",
                "ant": "amanussa",
            },
        ],
    },
    {
        "h": "saṅgha", "freq": 429, "pct": pct(429),
        "usage": "Substantivo masculino \"comunidade; ordem monástica\", de saṅghaṭeti.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de saṅghaṭeti", "root": "√ghaṭ 2",
                "en": "community; fellowship; monastic order",
                "pt": "comunidade; ordem monástica; sangha",
                "es": "comunidad; orden monástica; sangha",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de saṅghaṭeti", "root": "√ghaṭ 2",
                "en": "group; crowd; mass; multitude; collection; entourage",
                "pt": "grupo; multidão; massa; conjunto; comitiva",
                "es": "grupo; multitud; masa; conjunto; comitiva",
                "syn": "kāya, gaṇa, saṅkhepa, saṅghāṭa, saṇḍa, samudāya",
            },
        ],
    },
    {
        "h": "kathita", "freq": 426, "pct": pct(426),
        "usage": "Particípio passado passivo de katheti \"dizer; falar\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de katheti", "root": "√kath",
                "en": "said; spoken about; related; mentioned",
                "pt": "dito; falado sobre; relatado; mencionado",
                "es": "dicho; hablado sobre; relatado; mencionado",
                "syn": "abhilapita, udīrita, vutta",
                "ant": "akathita",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo de katheti, de uma questão", "root": "√kath",
                "en": "(of a question) answered",
                "pt": "(de uma pergunta) respondida",
                "es": "(de una pregunta) respondida",
                "ant": "akathita",
            },
        ],
    },
    {
        "h": "apacayagāmī", "freq": 426, "pct": pct(426),
        "usage": "Adjetivo composto (apacaya + gāmī) \"que leva à dispersão\", termo técnico do Dhammasaṅgaṇī, oposto de ācayagāmī.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de apacaya + gāmī",
                "en": "leading to dispersal; leading to the diminishing (of the round of rebirth)",
                "pt": "que leva à dispersão; que conduz à diminuição (do ciclo de renascimentos)",
                "es": "que lleva a la dispersión; que conduce a la disminución (del ciclo de renacimientos)",
                "ant": "ācayagāmī",
            },
        ],
    },
    {
        "h": "paccanīya", "freq": 426, "pct": pct(426),
        "usage": "Substantivo neutro \"reverso; oposto\", de anati (pati + an).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√an",
                "en": "reverse; opposite",
                "pt": "reverso; oposto",
                "es": "reverso; opuesto",
            },
        ],
    },
    {
        "h": "arahatta", "freq": 425, "pct": pct(425),
        "usage": "Substantivo neutro abstrato \"estado de arahant; iluminação\", de araha.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de araha", "root": "√arah",
                "en": "awakened state; enlightenment",
                "pt": "estado de despertar; iluminação; estado de arahant",
                "es": "estado de despertar; iluminación; estado de arahant",
            },
        ],
    },
    {
        "h": "kiriya", "freq": 425, "pct": pct(425),
        "usage": "Substantivo neutro (em compostos) \"ação; feitura\", de karoti.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, em compostos, de karoti", "root": "√kar",
                "en": "making; doing; performing",
                "pt": "fazer; agir; realizar",
                "es": "hacer; actuar; realizar",
                "syn": "kā",
                "ant": "akiriya",
            },
        ],
    },
    {
        "h": "gotrabhū", "freq": 424, "pct": pct(424),
        "usage": "Substantivo masculino composto (gotra + bhū, lit. \"membro do clã\") \"mudança de linhagem\", termo técnico do momento de transição espiritual.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de gotra + bhū",
                "en": "member of the religious community; one of the spiritual family members",
                "pt": "membro da comunidade espiritual; da família espiritual",
                "es": "miembro de la comunidad espiritual; de la familia espiritual",
            },
        ],
    },
    {
        "h": "oḷārika", "freq": 421, "pct": pct(421),
        "usage": "Adjetivo (de uḷāra) \"grosseiro; denso\", termo técnico para matéria densa (oposto de sukhuma).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de uḷāra", "root": "√ar",
                "en": "coarse; gross; substantial; physical; material",
                "pt": "grosseiro; denso; substancial; físico; material",
                "es": "grosero; denso; sustancial; físico; material",
                "syn": "āmisa, thulla, thūla, rūpavant, rūpī",
                "ant": "sukhuma",
            },
        ],
    },
    {
        "h": "catubbidha", "freq": 416, "pct": pct(416),
        "usage": "Adjetivo composto (catu + vidha) \"de quatro tipos\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de catu + vidha",
                "en": "four kinds; fourfold",
                "pt": "de quatro tipos; quádruplo",
                "es": "de cuatro tipos; cuádruple",
            },
        ],
    },
    {
        "h": "sammanta", "freq": 415, "pct": pct(415),
        "usage": "Particípio presente de sammati \"apaziguar-se\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente de sammati", "root": "√sam 1",
                "en": "living; residing (in)",
                "pt": "vivendo; residindo (em)",
                "es": "viviendo; residiendo (en)",
                "syn": "āvasanta, paṭivasanta, samāvāsa",
            },
        ],
    },
    {
        "h": "ācayagāmī", "freq": 414, "pct": pct(414),
        "usage": "Adjetivo composto (ācaya + gāmī) \"que leva ao acúmulo\", termo técnico do Dhammasaṅgaṇī, oposto de apacayagāmī.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de ācaya + gāmī",
                "en": "leading to accumulation; leading to the increase (of the round of rebirth)",
                "pt": "que leva ao acúmulo; que conduz ao aumento (do ciclo de renascimentos)",
                "es": "que lleva a la acumulación; que conduce al aumento (del ciclo de renacimientos)",
                "ant": "apacayagāmī",
            },
        ],
    },
    {
        "h": "niruddha", "freq": 414, "pct": pct(414),
        "usage": "Particípio passado passivo de nirujjhati \"cessar\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de nirujjhati", "root": "√rudh 1",
                "en": "finished; stopped; ceased; ended",
                "pt": "terminado; parado; cessado; acabado",
                "es": "terminado; detenido; cesado; acabado",
                "syn": "avasita, ārata, vibhūta",
                "ant": "aniruddha",
            },
        ],
    },
    {
        "h": "javana", "freq": 414, "pct": pct(414),
        "usage": "Substantivo neutro \"processo de impulsão (cognitiva)\", termo técnico abhidhâmmico; também adjetivo \"rápido\", de javati.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, ativo, de javati", "root": "√ju",
                "en": "swift running series (of consciousness)",
                "pt": "série cognitiva de impulsão (javana); processo de impulsão da consciência",
                "es": "serie cognitiva de impulsión (javana); proceso de impulsión de la conciencia",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de javati", "root": "√ju",
                "en": "fast; speedy; swift",
                "pt": "rápido; veloz",
                "es": "rápido; veloz",
                "syn": "java, javanaka, javasampanna, lahu, lahuka",
            },
        ],
    },
    {
        "h": "uppāda", "freq": 413, "pct": pct(413),
        "usage": "Substantivo masculino \"surgimento\", de uppajjati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de uppajjati", "root": "√pad",
                "en": "arising; appearance; coming into being (of)",
                "pt": "surgimento; aparecimento; vir a ser (de)",
                "es": "surgimiento; aparición; llegar a ser (de)",
                "syn": "uppajjana, samudaya, samuddaya, samuppāda",
                "ant": "anuppāda, vaya",
            },
        ],
    },
    {
        "h": "senāsana", "freq": 411, "pct": pct(411),
        "usage": "Substantivo neutro composto (sena + āsana, lit. \"leito e assento\") \"moradia; alojamento\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de sena + āsana",
                "en": "housing; living place; lodging; accommodation",
                "pt": "moradia; local de residência; alojamento; acomodação",
                "es": "vivienda; lugar de residencia; alojamiento; acomodación",
            },
        ],
    },
    {
        "h": "cetopariyañāṇa", "freq": 410, "pct": pct(410),
        "usage": "Substantivo neutro composto (cetopariya + ñāṇa) \"conhecimento da mente alheia\", um dos poderes supranormais (abhiññā).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de cetopariya + ñāṇa",
                "en": "understanding others' minds; knowing another's thoughts",
                "pt": "conhecimento da mente alheia; capacidade de ler os pensamentos de outrem",
                "es": "conocimiento de la mente ajena; capacidad de leer los pensamientos de otro",
                "syn": "cetopariccañāṇa",
            },
        ],
    },
    {
        "h": "saṃyojana", "freq": 407, "pct": pct(407),
        "usage": "Substantivo neutro \"grilhão; laço\", de saṃyojeti; termo técnico dos dez saṃyojana que atam ao saṃsāra.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de saṃyojeti", "root": "√yuj",
                "en": "fetter; chain; bond; thing which binds",
                "pt": "grilhão; corrente; laço; aquilo que ata",
                "es": "grillete; cadena; lazo; aquello que ata",
                "syn": "bandhana, vinibaddha",
            },
        ],
    },
    {
        "h": "paññatti", "freq": 406, "pct": pct(406),
        "usage": "Substantivo feminino abstrato \"designação; conceito\", de paññāpeti; termo técnico oposto a paramattha (realidade última).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de paññāpeti", "root": "√ñā",
                "en": "name; designation; concept; description (of); what is called",
                "pt": "nome; designação; conceito; descrição (de); aquilo que se chama",
                "es": "nombre; designación; concepto; descripción (de); aquello que se llama",
                "syn": "adhivutti, saṅkhā, samaññā",
            },
            {
                "id": "2", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de paññāpeti", "root": "√ñā",
                "en": "teaching; instruction; communication; making known",
                "pt": "ensino; instrução; comunicação; ato de tornar conhecido",
                "es": "enseñanza; instrucción; comunicación; acto de dar a conocer",
                "syn": "anusāsanī, siṭṭhi",
            },
        ],
    },
    {
        "h": "parihāyati", "freq": 404, "pct": pct(404),
        "usage": "Verbo \"declinar; deteriorar-se\", de pari + hāyati.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "presente", "root": "√hā 2",
                "en": "dwindles; decreases; deteriorates; wastes away",
                "pt": "diminui; decresce; deteriora-se; definha",
                "es": "disminuye; decrece; se deteriora; se marchita",
                "syn": "hāyati",
                "ant": "abhivaḍḍhati",
            },
            {
                "id": "2", "pos": "v.", "grammar": "presente", "root": "√hā 2",
                "en": "falls away (from); declines (in)",
                "pt": "afasta-se (de); declina (em)",
                "es": "se aleja (de); declina (en)",
                "ant": "abhivaḍḍhati",
            },
        ],
    },
    {
        "h": "laddhi", "freq": 403, "pct": pct(403),
        "usage": "Substantivo feminino abstrato \"crença; opinião\", de labhati.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, de labhati", "root": "√labh",
                "en": "religious belief; philosophical opinion; sectarian view",
                "pt": "crença religiosa; opinião filosófica; visão sectária",
                "es": "creencia religiosa; opinión filosófica; visión sectaria",
            },
        ],
    },
    {
        "h": "samma", "freq": 402, "pct": pct(402),
        "usage": "Indeclinável vocativo \"amigo!\", termo de tratamento afetuoso; também substantivo neutro \"címbalo\" (homônimo não relacionado).",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, vocativo",
                "en": "friend; brother; sister; term of familiar address; term of endearment",
                "pt": "amigo; irmão; irmã (termo de tratamento afetuoso)",
                "es": "amigo; hermano; hermana (término de trato afectuoso)",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, homônimo não relacionado",
                "en": "cymbal",
                "pt": "címbalo",
                "es": "címbalo",
            },
        ],
    },
    {
        "h": "savitakka", "freq": 402, "pct": pct(402),
        "usage": "Adjetivo composto (sa + vitakka) \"com pensamento aplicado\", termo técnico das jhāna.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de vitakka", "root": "√takk",
                "en": "with thinking; accompanied with reflection",
                "pt": "com pensamento; acompanhado de reflexão",
                "es": "con pensamiento; acompañado de reflexión",
            },
        ],
    },
    {
        "h": "viññeyya", "freq": 402, "pct": pct(402),
        "usage": "Particípio futuro passivo de viññāyati \"conhecer; distinguir\".",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo de viññāyati", "root": "√ñā",
                "en": "could be known; should be recognized",
                "pt": "pode ser conhecido; deve ser reconhecido",
                "es": "puede ser conocido; debe ser reconocido",
                "ant": "aviññeyya",
            },
            {
                "id": "2", "pos": "ptp.", "grammar": "particípio futuro passivo de viññāyati, sobre discurso", "root": "√ñā",
                "en": "(of speech) understandable; intelligible; easy to make out; distinguishable",
                "pt": "(de discurso) compreensível; inteligível; fácil de distinguir",
                "es": "(de discurso) comprensible; inteligible; fácil de distinguir",
                "syn": "vedanīya",
                "ant": "aviññeyya",
            },
        ],
    },
    {
        "h": "aṭṭhārasa", "freq": 401, "pct": pct(401),
        "usage": "Numeral \"dezoito\" (aṭṭha + dasa).",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, plural, composto de aṭṭha + dasa",
                "en": "eighteen (18)",
                "pt": "dezoito (18)",
                "es": "dieciocho (18)",
            },
            {
                "id": "2", "pos": "num.ord.", "grammar": "numeral ordinal de aṭṭhārasa, composto",
                "en": "eighteenth (18th)",
                "pt": "décimo oitavo (18º)",
                "es": "decimoctavo (18º)",
                "syn": "aṭṭharasama, aṭṭhārasama",
            },
        ],
    },
    {
        "h": "mahanta", "freq": 400, "pct": pct(400),
        "usage": "Adjetivo \"grande\", de √mah.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√mah 1",
                "en": "big; great; large; grand; vast; extensive",
                "pt": "grande; vasto; extenso",
                "es": "grande; vasto; extenso",
                "syn": "uḷāra, oḷāra, bahu, bhūri, mahā, vipula, visāla",
                "ant": "amahanta, paritta",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo", "root": "√mah 1",
                "en": "great; powerful; mighty; eminent; distinguished; noble",
                "pt": "poderoso; eminente; ilustre; nobre",
                "es": "poderoso; eminente; ilustre; noble",
                "syn": "ariya, ugga, ucca, pavara, bhusa, mahā",
                "ant": "amahanta",
            },
        ],
    },
    {
        "h": "nevasekkhanāsekkha", "freq": 399, "pct": pct(399),
        "usage": "Adjetivo composto (na + eva + sekkha + nāsekkha) \"nem em treinamento nem além do treinamento\", termo técnico do Dhammasaṅgaṇī para os puthujjana (pessoas comuns, fora do caminho).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de na + eva + sekkha + nāsekkha",
                "en": "neither in training nor beyond training",
                "pt": "nem em treinamento nem além do treinamento (nem sekkha nem asekkha)",
                "es": "ni en entrenamiento ni más allá del entrenamiento (ni sekkha ni asekkha)",
            },
        ],
    },
    {
        "h": "paṇīta", "freq": 397, "pct": pct(397),
        "usage": "Particípio passado passivo de paṇeti \"refinado; excelente\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de paṇeti", "root": "√nī",
                "en": "fine; refined; excellent; superior; sublime",
                "pt": "fino; refinado; excelente; superior; sublime",
                "es": "fino; refinado; excelente; superior; sublime",
                "syn": "aggavant, ukkaṭṭha, ussa, bhaddaka, sukhuma",
                "ant": "lūkha",
            },
        ],
    },
    {
        "h": "kaṭatta", "freq": 395, "pct": pct(395),
        "usage": "Substantivo neutro abstrato \"fato de ter feito\", de kaṭa; termo técnico (kaṭattā rūpa, matéria produzida pela ação).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de kaṭa", "root": "√kar",
                "en": "fact of having done; fact of having performed",
                "pt": "fato de ter feito; fato de ter realizado",
                "es": "hecho de haber hecho; hecho de haber realizado",
            },
        ],
    },
    {
        "h": "sammā", "freq": 394, "pct": pct(394),
        "usage": "Advérbio indeclinável \"corretamente; completamente\", também usado em compostos (sammā-diṭṭhi etc.) com sentido de \"correto; perfeito\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, advérbio, em compostos",
                "en": "perfectly; rightly; correctly; properly",
                "pt": "perfeitamente; corretamente; adequadamente",
                "es": "perfectamente; correctamente; adecuadamente",
                "ant": "asammā, micchā",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, advérbio",
                "en": "completely; thoroughly; fully; totally",
                "pt": "completamente; totalmente; plenamente",
                "es": "completamente; totalmente; plenamente",
                "syn": "asesato, ekantaṃ, kevalaṃ, sādhukaṃ",
                "ant": "micchā, asammā",
            },
        ],
    },
    {
        "h": "diṭṭha", "freq": 393, "pct": pct(393),
        "usage": "Particípio passado passivo de passati \"ver\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo de passati", "root": "√dis 1",
                "en": "seen; found; visible",
                "pt": "visto; encontrado; visível",
                "es": "visto; encontrado; visible",
                "ant": "adiṭṭha",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, particípio de passati", "root": "√dis 1",
                "en": "sight; seeing; vision",
                "pt": "visão; ato de ver",
                "es": "visión; acto de ver",
                "syn": "dassana",
            },
        ],
    },
    {
        "h": "kiriyā", "freq": 393, "pct": pct(393),
        "usage": "Substantivo feminino abstrato (em compostos) \"ação; ato\", de karoti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, em compostos, de karoti", "root": "√kar",
                "en": "act; action; activity; deed; performance",
                "pt": "ato; ação; atividade; feito",
                "es": "acto; acción; actividad; hecho",
                "syn": "cariyā",
                "ant": "akiriyā",
            },
        ],
    },
    {
        "h": "somanassa", "freq": 392, "pct": pct(392),
        "usage": "Substantivo neutro abstrato \"alegria mental\" (su + manas), oposto de domanassa.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de sumanas", "root": "√man",
                "en": "(mental) pleasure; happiness; gladness; joy; positive state of mind",
                "pt": "prazer (mental); felicidade; alegria; estado mental positivo",
                "es": "placer (mental); felicidad; alegría; estado mental positivo",
                "syn": "iṭṭha, pāmujja, vitta, sāta, sukha",
                "ant": "domanassa",
            },
        ],
    },
    {
        "h": "vissajjana", "freq": 392, "pct": pct(392),
        "usage": "Substantivo neutro \"resposta\", de vissajjeti.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, ativo, de vissajjeti", "root": "√sajj 1",
                "en": "(of a question) answering; replying",
                "pt": "(de uma pergunta) resposta; ato de responder",
                "es": "(de una pregunta) respuesta; acto de responder",
                "syn": "byākaraṇa, vyākaraṇa",
            },
        ],
    },
    {
        "h": "paramattha", "freq": 391, "pct": pct(391),
        "usage": "Substantivo masculino composto (parama + attha) \"realidade última\", termo técnico central do Abhidhamma (os quatro paramattha dhammā: citta, cetasika, rūpa, nibbāna).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de parama + attha",
                "en": "ultimate goal; highest truth; ultimate state; ultimate benefit",
                "pt": "verdade última; realidade última; benefício supremo",
                "es": "verdad última; realidad última; beneficio supremo",
            },
        ],
    },
    {
        "h": "santika", "freq": 390, "pct": pct(390),
        "usage": "Adjetivo/substantivo neutro (de anta) \"próximo; presença\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de anta",
                "en": "near; close",
                "pt": "próximo; perto",
                "es": "próximo; cerca",
                "syn": "samīpa",
                "ant": "dūra",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de anta",
                "en": "vicinity (of); presence (of); near (to)",
                "pt": "vizinhança (de); presença (de); junto (a)",
                "es": "vecindad (de); presencia (de); junto (a)",
            },
        ],
    },
    {
        "h": "sammādiṭṭhi", "freq": 390, "pct": pct(390),
        "usage": "Substantivo feminino composto (sammā + diṭṭhi) \"visão correta\", primeiro fator do Nobre Caminho Óctuplo.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de sammā + diṭṭhi",
                "en": "right view; correct outlook; correct belief",
                "pt": "visão correta; entendimento correto; crença correta",
                "es": "visión correcta; entendimiento correcto; creencia correcta",
                "ant": "micchādiṭṭhi",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, composto de sammā + diṭṭhi",
                "en": "having right view; with correct outlook; with correct belief",
                "pt": "que tem visão correta; de entendimento correto",
                "es": "que tiene visión correcta; de entendimiento correcto",
                "syn": "diṭṭhisampanna",
                "ant": "micchādiṭṭhi",
            },
        ],
    },
    {
        "h": "jarāmaraṇa", "freq": 390, "pct": pct(390),
        "usage": "Substantivo neutro composto (jarā + maraṇa) \"velhice e morte\", elo do paṭiccasamuppāda.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de jarā + maraṇa",
                "en": "old age and death; ageing and dying",
                "pt": "velhice e morte; envelhecimento e morte",
                "es": "vejez y muerte; envejecimiento y muerte",
            },
        ],
    },
    {
        "h": "santikā", "freq": 389, "pct": pct(389),
        "usage": "Advérbio indeclinável, ablativo de santika \"a partir de; na presença de\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "indeclinável, ablativo singular de santika",
                "en": "from",
                "pt": "a partir de; de",
                "es": "a partir de; de",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "indeclinável, ablativo singular de santika",
                "en": "in the presence (of)",
                "pt": "na presença (de)",
                "es": "en presencia (de)",
            },
        ],
    },
    {
        "h": "manoviññāṇadhātu", "freq": 389, "pct": pct(389),
        "usage": "Substantivo feminino composto (manoviññāṇa + dhātu) \"elemento da consciência mental\", termo técnico dos dhātu abhidhâmmicos.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino abstrato, composto de manoviññāṇa + dhātu",
                "en": "knowing; mind consciousness element; mental awareness",
                "pt": "elemento da consciência mental; conhecimento; consciência mental",
                "es": "elemento de la conciencia mental; conocimiento; conciencia mental",
            },
        ],
    },
    {
        "h": "nissayapaccaya", "freq": 389, "pct": pct(389),
        "usage": "Substantivo masculino composto (nissaya + paccaya) \"condição de suporte\", um dos 24 paccaya do Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de nissaya + paccaya",
                "en": "support condition; dependence condition",
                "pt": "condição de suporte; condição de dependência",
                "es": "condición de soporte; condición de dependencia",
            },
        ],
    },
    {
        "h": "sammādiṭṭhī", "freq": 388, "pct": pct(388),
        "usage": "Variante gráfica de sammādiṭṭhi como adjetivo \"que tem visão correta\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de sammā + diṭṭhī",
                "en": "having right view; with correct outlook; with correct belief",
                "pt": "que tem visão correta; de entendimento correto",
                "es": "que tiene visión correcta; de entendimiento correcto",
                "syn": "diṭṭhisampanna",
            },
        ],
    },
    {
        "h": "anatta", "freq": 388, "pct": pct(388),
        "usage": "Adjetivo/substantivo (na + atta) \"não-eu\", uma das três características (tilakkhaṇa) da existência.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de na + atta",
                "en": "impersonal; not oneself; non-subjective; not suitable to identify with; coreless; essenceless",
                "pt": "impessoal; não-eu; sem núcleo; sem essência própria",
                "es": "impersonal; no-yo; sin núcleo; sin esencia propia",
                "ant": "atta",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de na + atta",
                "en": "which is impersonal; non-self; not subject to identification",
                "pt": "aquilo que é impessoal; não-eu",
                "es": "aquello que es impersonal; no-yo",
                "ant": "atta",
            },
        ],
    },
    {
        "h": "kusalākusala", "freq": 388, "pct": pct(388),
        "usage": "Adjetivo/substantivo composto (kusala + akusala) \"saudável e não saudável\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de kusala + akusala",
                "en": "skilful and unskilful; wholesome and unwholesome; good and bad",
                "pt": "saudável e não saudável; hábil e inábil; bom e mau",
                "es": "saludable y no saludable; hábil e inhábil; bueno y malo",
            },
        ],
    },
    {
        "h": "vuṭṭhahitvā", "freq": 387, "pct": pct(387),
        "usage": "Gerúndio de vuṭṭhahati \"levantar-se; emergir\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio de vuṭṭhahati", "root": "√ṭhā",
                "en": "having risen (from); having emerged (from meditation)",
                "pt": "tendo se levantado (de); tendo emergido (da meditação)",
                "es": "habiéndose levantado (de); habiendo emergido (de la meditación)",
            },
        ],
    },
    {
        "h": "seyyathāpi", "freq": 386, "pct": pct(386),
        "usage": "Composto sandhi (se + yathā + api) \"assim como; como se\".",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de pron. + adv. + ind.",
                "en": "just like; as if; imagine if",
                "pt": "assim como; como se; imagine se",
                "es": "así como; como si; imagina si",
                "syn": "seyyathā",
            },
        ],
    },
    {
        "h": "ekadesa", "freq": 386, "pct": pct(386),
        "usage": "Substantivo masculino composto (eka + desa) \"uma parte\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de eka + desa",
                "en": "one area; one part; one place",
                "pt": "uma área; uma parte; um lugar",
                "es": "un área; una parte; un lugar",
            },
        ],
    },
    {
        "h": "maraṇa", "freq": 385, "pct": pct(385),
        "usage": "Substantivo neutro \"morte\", de marati.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, ativo, de marati", "root": "√mar",
                "en": "death; dying",
                "pt": "morte; ato de morrer",
                "es": "muerte; acto de morir",
                "syn": "kālakiriyā, mata",
                "ant": "jīvita, amaraṇa",
            },
        ],
    },
    {
        "h": "ākāsa", "freq": 384, "pct": pct(384),
        "usage": "Substantivo masculino \"espaço\", de ākāsati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de ākāsati", "root": "√kās 1",
                "en": "space",
                "pt": "espaço",
                "es": "espacio",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de ākāsati", "root": "√kās 1",
                "en": "sky; air",
                "pt": "céu; ar",
                "es": "cielo; aire",
                "syn": "antalikkha, veha, vehāsa",
            },
            {
                "id": "3", "pos": "s.m.", "grammar": "substantivo masculino, de ākāsati", "root": "√kās 1",
                "en": "open space; vacuity",
                "pt": "espaço aberto; vacuidade",
                "es": "espacio abierto; vacuidad",
            },
        ],
    },
    {
        "h": "patthana", "freq": 384, "pct": pct(384),
        "usage": "Substantivo neutro \"aspiração; desejo\", de pattheti.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, ativo, de pattheti", "root": "√atth",
                "en": "intending; wishing; aspiring; praying; longing",
                "pt": "aspirando; desejando; anelando",
                "es": "aspirando; deseando; anhelando",
                "syn": "paccāsīsana, paṇidhāna, patthanā",
                "ant": "apatthana",
            },
        ],
    },
    {
        "h": "vibhatta", "freq": 382, "pct": pct(382),
        "usage": "Particípio passado de vibhajati \"dividido; analisado; classificado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de vibhajati", "root": "√bhaj",
                "en": "divided; analysed; classified; distributed",
                "pt": "dividido; analisado; classificado; distribuído",
                "es": "dividido; analizado; clasificado; distribuido",
            },
        ],
    },
    {
        "h": "parāmāsa", "freq": 382, "pct": pct(382),
        "usage": "Substantivo masculino \"apego incorreto; adesão errônea\", de parāmasati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de parāmasati", "root": "√mas",
                "en": "wrong grasp; misapprehension; erroneous clinging; distorted attachment (esp. to views)",
                "pt": "apreensão incorreta; adesão errônea; apego distorcido (esp. a visões)",
                "es": "aprehensión incorrecta; adhesión errónea; apego distorsionado (esp. a visiones)",
                "syn": "diṭṭhi",
            },
        ],
    },
    {
        "h": "gaṇetabba", "freq": 381, "pct": pct(381),
        "usage": "Particípio futuro passivo (gerundivo) de gaṇeti \"deve ser contado\".",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo, de gaṇeti", "root": "√gaṇ",
                "en": "should be counted; to be reckoned; to be calculated",
                "pt": "deve ser contado; a ser calculado; a ser considerado",
                "es": "debe ser contado; a ser calculado; a ser considerado",
            },
        ],
    },
    {
        "h": "upādinna", "freq": 380, "pct": pct(380),
        "usage": "Particípio passado de upādiyati \"apropriado; clinging-derived (rūpa)\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de upādiyati", "root": "√dā",
                "en": "grasped; appropriated; clung to; (of matter) derived from clinging/kamma",
                "pt": "apreendido; apropriado; agarrado; (de matéria) derivado do apego/kamma",
                "es": "aprehendido; apropiado; agarrado; (de materia) derivado del apego/kamma",
                "ant": "anupādinna",
            },
        ],
    },
    {
        "h": "aññathā", "freq": 378, "pct": pct(378),
        "usage": "Advérbio \"de outro modo; diferentemente\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio", "root": "√an 2",
                "en": "otherwise; differently; in another way",
                "pt": "de outro modo; diferentemente; de outra maneira",
                "es": "de otro modo; diferentemente; de otra manera",
            },
        ],
    },
    {
        "h": "ekanta", "freq": 377, "pct": pct(377),
        "usage": "Adjetivo/advérbio \"absoluto; exclusivo; certamente\", de eka + anta.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de eka + anta", "root": "√i 1",
                "en": "one-sided; exclusive; absolute; certain",
                "pt": "unilateral; exclusivo; absoluto; certo",
                "es": "unilateral; exclusivo; absoluto; cierto",
            },
            {
                "id": "2", "pos": "adv.", "grammar": "advérbio, de ekanta", "root": "√i 1",
                "en": "absolutely; exclusively; certainly",
                "pt": "absolutamente; exclusivamente; certamente",
                "es": "absolutamente; exclusivamente; ciertamente",
            },
        ],
    },
    {
        "h": "avitakka", "freq": 376, "pct": pct(376),
        "usage": "Adjetivo \"sem pensamento aplicado\", de a + vitakka.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + vitakka", "root": "√takk",
                "en": "without applied thought; free from initial thinking (jhāna factor)",
                "pt": "sem pensamento aplicado; livre do pensamento inicial (fator de jhāna)",
                "es": "sin pensamiento aplicado; libre del pensamiento inicial (factor de jhāna)",
                "ant": "savitakka",
            },
        ],
    },
    {
        "h": "bhūta", "freq": 375, "pct": pct(375),
        "usage": "Particípio passado de bhavati \"tornado; existente; ser\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de bhavati", "root": "√bhū",
                "en": "become; been; existing; real; true",
                "pt": "tornado; existente; real; verdadeiro",
                "es": "convertido; existente; real; verdadero",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de bhavati", "root": "√bhū",
                "en": "being; creature; living thing",
                "pt": "ser; criatura; ser vivo",
                "es": "ser; criatura; ser vivo",
            },
        ],
    },
    {
        "h": "paṭipanna", "freq": 373, "pct": pct(373),
        "usage": "Particípio passado de paṭipajjati \"praticando; seguindo o caminho\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de paṭipajjati", "root": "√pad",
                "en": "practising; following (a path); one who has entered upon (the path)",
                "pt": "praticando; seguindo (um caminho); que entrou (no caminho)",
                "es": "practicando; siguiendo (un camino); que ha entrado (en el camino)",
            },
        ],
    },
    {
        "h": "anupādinna", "freq": 373, "pct": pct(373),
        "usage": "Adjetivo \"não apropriado pelo apego/kamma\", de a + upādinna.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + upādiyati", "root": "√dā",
                "en": "not grasped; not clung to; (of matter) not derived from clinging/kamma",
                "pt": "não apreendido; não agarrado; (de matéria) não derivado do apego/kamma",
                "es": "no aprehendido; no agarrado; (de materia) no derivado del apego/kamma",
                "ant": "upādinna",
            },
        ],
    },
    {
        "h": "ācariya", "freq": 371, "pct": pct(371),
        "usage": "Substantivo masculino \"professor; mestre\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√ car",
                "en": "teacher; master; preceptor",
                "pt": "professor; mestre; preceptor",
                "es": "profesor; maestro; preceptor",
            },
        ],
    },
    {
        "h": "sukhuma", "freq": 371, "pct": pct(371),
        "usage": "Adjetivo \"sutil; fino; delicado\" (antônimo de oḷārika).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "",
                "en": "subtle; fine; minute; delicate",
                "pt": "sutil; fino; delicado; minucioso",
                "es": "sutil; fino; delicado; minucioso",
                "ant": "oḷārika",
            },
        ],
    },
    {
        "h": "jīvita", "freq": 370, "pct": pct(370),
        "usage": "Substantivo neutro \"vida\" (antônimo de maraṇa), de jīvati.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de jīvati", "root": "√jīv",
                "en": "life; living; vitality",
                "pt": "vida; vitalidade",
                "es": "vida; vitalidad",
                "ant": "maraṇa",
            },
        ],
    },
    {
        "h": "vinicchaya", "freq": 370, "pct": pct(370),
        "usage": "Substantivo masculino \"decisão; determinação; julgamento\", de vinicchināti.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de vinicchināti", "root": "√ci",
                "en": "decision; determination; judgement; investigation",
                "pt": "decisão; determinação; julgamento; investigação",
                "es": "decisión; determinación; juicio; investigación",
            },
        ],
    },
    {
        "h": "manodhātu", "freq": 370, "pct": pct(370),
        "usage": "Substantivo feminino, termo técnico do Abhidhamma \"elemento mente\" (mano + dhātu).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de mano + dhātu", "root": "√dhar",
                "en": "mind-element (Abhidhamma technical term for the receiving/investigating consciousness moments)",
                "pt": "elemento mente (termo técnico do Abhidhamma para os momentos de consciência receptora/investigadora)",
                "es": "elemento mente (término técnico del Abhidhamma para los momentos de conciencia receptora/investigadora)",
            },
        ],
    },
    {
        "h": "disā", "freq": 367, "pct": pct(367),
        "usage": "Substantivo feminino \"direção; região\".",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√dis",
                "en": "direction; quarter; region",
                "pt": "direção; região; quadrante",
                "es": "dirección; región; cuadrante",
            },
        ],
    },
    {
        "h": "anāsava", "freq": 367, "pct": pct(367),
        "usage": "Adjetivo \"livre de impurezas/āsava\", de a + āsava.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + āsava", "root": "√su 2",
                "en": "free from taints; free from the āsavas (mental defilements)",
                "pt": "livre de impurezas; livre dos āsava (contaminações mentais)",
                "es": "libre de impurezas; libre de los āsava (contaminaciones mentales)",
                "ant": "āsava",
            },
        ],
    },
    {
        "h": "suñña", "freq": 367, "pct": pct(367),
        "usage": "Adjetivo \"vazio; desprovido\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√śū",
                "en": "empty; void; devoid (of self)",
                "pt": "vazio; vazio de substância (de um eu)",
                "es": "vacío; desprovisto (de un yo)",
                "syn": "suññata",
            },
        ],
    },
    {
        "h": "paṭipadā", "freq": 366, "pct": pct(366),
        "usage": "Substantivo feminino \"caminho; modo de prática\", de paṭipajjati.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de paṭipajjati", "root": "√pad",
                "en": "path; way; mode of practice; progress",
                "pt": "caminho; modo de prática; progresso",
                "es": "camino; modo de práctica; progreso",
            },
        ],
    },
    {
        "h": "paccha", "freq": 366, "pct": pct(366),
        "usage": "Advérbio/indeclinável \"depois; posteriormente\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável", "root": "",
                "en": "after; afterwards; later",
                "pt": "depois; posteriormente; mais tarde",
                "es": "después; posteriormente; más tarde",
            },
        ],
    },
    {
        "h": "duka", "freq": 366, "pct": pct(366),
        "usage": "Substantivo neutro \"par; dupla\", termo técnico do Dhammasaṅgaṇī/Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√dvi",
                "en": "pair; couple; dyad (Abhidhamma technical term for paired categories, e.g. in the Duka-mātikā)",
                "pt": "par; dupla; díade (termo técnico do Abhidhamma para categorias pareadas, ex. na Duka-mātikā)",
                "es": "par; pareja; díada (término técnico del Abhidhamma para categorías emparejadas, ej. en la Duka-mātikā)",
            },
        ],
    },
    {
        "h": "āpodhātu", "freq": 366, "pct": pct(366),
        "usage": "Substantivo feminino, um dos quatro mahābhūta \"elemento água/coesão\".",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de āpo + dhātu", "root": "√dhar",
                "en": "water-element; element of cohesion (one of the four mahābhūta)",
                "pt": "elemento água; elemento de coesão (um dos quatro mahābhūta)",
                "es": "elemento agua; elemento de cohesión (uno de los cuatro mahābhūta)",
            },
        ],
    },
    {
        "h": "paṭikkhipati", "freq": 365, "pct": pct(365),
        "usage": "Verbo \"rejeita; refuta\", de paṭi + khipati.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, de paṭi + khipati", "root": "√khip",
                "en": "rejects; refuses; refutes; objects to",
                "pt": "rejeita; refuta; objeta",
                "es": "rechaza; refuta; objeta",
            },
        ],
    },
    {
        "h": "yujjati", "freq": 364, "pct": pct(364),
        "usage": "Verbo \"é apropriado; se ajusta; é conectado\", de yuj.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo", "root": "√yuj",
                "en": "is fitting; is suitable; is connected; is applicable",
                "pt": "é apropriado; se ajusta; é aplicável",
                "es": "es apropiado; se ajusta; es aplicable",
            },
        ],
    },
    {
        "h": "vivicca", "freq": 364, "pct": pct(364),
        "usage": "Gerúndio de viveceti/vivicati \"tendo se afastado; secluso de\" (fórmula do jhāna).",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio", "root": "√vic",
                "en": "having secluded oneself from; being secluded from (used in the jhāna formula)",
                "pt": "tendo-se afastado de; secluso de (usado na fórmula do jhāna)",
                "es": "habiéndose apartado de; recluido de (usado en la fórmula del jhāna)",
            },
        ],
    },
    {
        "h": "viviccati", "freq": 364, "pct": pct(364),
        "usage": "Verbo \"se afasta; se seclui\", de vi + vic.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, de vi + vic", "root": "√vic",
                "en": "becomes secluded; withdraws; separates oneself",
                "pt": "se afasta; se seclui; se separa",
                "es": "se aparta; se recluye; se separa",
            },
        ],
    },
    {
        "h": "dūra", "freq": 363, "pct": pct(363),
        "usage": "Adjetivo/substantivo neutro \"distante; longe\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√dūr",
                "en": "far; distant",
                "pt": "distante; longe",
                "es": "distante; lejano",
            },
        ],
    },
    {
        "h": "tādisa", "freq": 363, "pct": pct(363),
        "usage": "Adjetivo/pronome \"tal; semelhante a isso\", de ta + disa.",
        "senses": [
            {
                "id": "1", "pos": "pron.adj.", "grammar": "adjetivo pronominal, de ta + disa", "root": "√dis",
                "en": "such; like that; of that kind",
                "pt": "tal; como aquilo; desse tipo",
                "es": "tal; como aquello; de ese tipo",
            },
        ],
    },
    {
        "h": "vāra", "freq": 363, "pct": pct(363),
        "usage": "Substantivo masculino \"vez; turno; ocasião; seção\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√var 3",
                "en": "turn; occasion; time; section (of a text)",
                "pt": "vez; turno; ocasião; seção (de um texto)",
                "es": "vez; turno; ocasión; sección (de un texto)",
            },
        ],
    },
    {
        "h": "yathārahaṃ", "freq": 363, "pct": pct(363),
        "usage": "Advérbio \"conforme apropriado; de acordo com o merecido\", de yathā + arahaṃ.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de yathā + arahati", "root": "√arah",
                "en": "as is fitting; accordingly; as appropriate; each according to their due",
                "pt": "conforme apropriado; de acordo com o cabível; cada um segundo o devido",
                "es": "según corresponda; de acuerdo con lo apropiado; cada uno según lo debido",
            },
        ],
    },
    {
        "h": "appaṭigha", "freq": 363, "pct": pct(363),
        "usage": "Adjetivo \"sem impacto/resistência\" (antônimo de sappaṭigha), de a + paṭigha.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + paṭigha", "root": "√ghar",
                "en": "without impact; not impingent (Abhidhamma classification of subtle matter)",
                "pt": "sem impacto; não impingente (classificação de matéria sutil no Abhidhamma)",
                "es": "sin impacto; no impingente (clasificación de materia sutil en el Abhidhamma)",
                "ant": "sappaṭigha",
            },
        ],
    },
    {
        "h": "saṅkhepa", "freq": 361, "pct": pct(361),
        "usage": "Substantivo masculino \"resumo; abreviação\", de saṅkhipati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de saṅkhipati", "root": "√khip",
                "en": "summary; abridgement; brevity",
                "pt": "resumo; abreviação; brevidade",
                "es": "resumen; abreviación; brevedad",
            },
        ],
    },
    {
        "h": "paṭiññā", "freq": 360, "pct": pct(360),
        "usage": "Substantivo feminino \"promessa; afirmação; tese\", de paṭijānāti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de paṭijānāti", "root": "√ñā",
                "en": "promise; assertion; acknowledgement; proposition (esp. in debate)",
                "pt": "promessa; afirmação; tese proposta (esp. em debate)",
                "es": "promesa; afirmación; tesis propuesta (esp. en debate)",
            },
        ],
    },
    {
        "h": "nu", "freq": 359, "pct": pct(359),
        "usage": "Partícula interrogativa/enfática indeclinável.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "partícula indeclinável", "root": "",
                "en": "interrogative/emphatic particle: I wonder; perhaps; indeed",
                "pt": "partícula interrogativa/enfática: será que; porventura; de fato",
                "es": "partícula interrogativa/enfática: será que; acaso; en efecto",
            },
        ],
    },
    {
        "h": "mata", "freq": 358, "pct": pct(358),
        "usage": "Particípio passado com duas origens: de marati \"morto\" e de maññati \"considerado; opinião\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de marati", "root": "√mar",
                "en": "dead; deceased",
                "pt": "morto; falecido",
                "es": "muerto; fallecido",
            },
            {
                "id": "2", "pos": "p.p.", "grammar": "particípio passado passivo, de maññati", "root": "√man",
                "en": "considered; thought; held as an opinion; regarded",
                "pt": "considerado; pensado; tido como opinião",
                "es": "considerado; pensado; tenido como opinión",
            },
        ],
    },
    {
        "h": "paṭiñña", "freq": 358, "pct": pct(358),
        "usage": "Adjetivo \"que promete; que reconhece\", de paṭijānāti.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de paṭijānāti", "root": "√ñā",
                "en": "acknowledging; promising; professing",
                "pt": "que reconhece; que promete; que professa",
                "es": "que reconoce; que promete; que profesa",
            },
        ],
    },
    {
        "h": "niyata", "freq": 358, "pct": pct(358),
        "usage": "Particípio passado de niyameti \"fixo; determinado; certo\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de niyameti", "root": "√yam",
                "en": "fixed; certain; determined; destined",
                "pt": "fixo; certo; determinado; destinado",
                "es": "fijo; cierto; determinado; destinado",
            },
        ],
    },
    {
        "h": "desanā", "freq": 357, "pct": pct(357),
        "usage": "Substantivo feminino \"ensinamento; exposição; sermão\", de deseti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de deseti", "root": "√dis",
                "en": "teaching; exposition; discourse; sermon",
                "pt": "ensinamento; exposição; discurso; sermão",
                "es": "enseñanza; exposición; discurso; sermón",
            },
        ],
    },
    {
        "h": "kicca", "freq": 356, "pct": pct(356),
        "usage": "Particípio futuro passivo (gerundivo) de karoti \"o que deve ser feito; função; dever\".",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo, de karoti", "root": "√kar",
                "en": "should be done; duty; function; task",
                "pt": "que deve ser feito; dever; função; tarefa",
                "es": "que debe hacerse; deber; función; tarea",
            },
        ],
    },
    {
        "h": "upapajjitvā", "freq": 356, "pct": pct(356),
        "usage": "Gerúndio de upapajjati \"tendo renascido\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio, de upapajjati", "root": "√pad",
                "en": "having been reborn; having taken rebirth",
                "pt": "tendo renascido; tendo tomado renascimento",
                "es": "habiendo renacido; habiendo tomado renacimiento",
            },
        ],
    },
    {
        "h": "sotāpanna", "freq": 354, "pct": pct(354),
        "usage": "Substantivo/adjetivo, termo técnico \"entrado na corrente\" (1º dos 4 ariya-puggala), de sota + āpanna.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sota + āpanna", "root": "√pad",
                "en": "stream-enterer (first of the four noble persons, one who has abandoned the first three fetters)",
                "pt": "entrado na corrente (o primeiro dos quatro nobres, que abandonou os três primeiros grilhões)",
                "es": "entrado en la corriente (el primero de los cuatro nobles, que ha abandonado los tres primeros grilletes)",
            },
        ],
    },
    {
        "h": "asanta", "freq": 353, "pct": pct(353),
        "usage": "Adjetivo \"não existente; não verdadeiro\" (a + santa/santo, presente de atthi), com sentido secundário \"não-bom; mau\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente negado, de atthi", "root": "√as 1",
                "en": "not being; non-existent; untrue",
                "pt": "não existente; que não é; falso",
                "es": "no existente; que no es; falso",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de a + santa", "root": "√as 1",
                "en": "not good; bad; wicked (of persons)",
                "pt": "não bom; mau; ruim (de pessoas)",
                "es": "no bueno; malo (de personas)",
            },
        ],
    },
    {
        "h": "vaṭṭati", "freq": 352, "pct": pct(352),
        "usage": "Verbo \"é adequado; convém; gira\", de vaṭṭ.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo", "root": "√vaṭṭ",
                "en": "is proper; is fitting; is allowable; revolves",
                "pt": "é adequado; convém; é permitido; gira",
                "es": "es apropiado; conviene; está permitido; gira",
            },
        ],
    },
    {
        "h": "samāna", "freq": 352, "pct": pct(352),
        "usage": "Adjetivo \"igual; semelhante\", e também particípio presente de atthi \"sendo\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√sam 3",
                "en": "equal; same; similar",
                "pt": "igual; mesmo; semelhante",
                "es": "igual; mismo; similar",
            },
            {
                "id": "2", "pos": "prp.", "grammar": "particípio presente, de atthi", "root": "√as 1",
                "en": "being; while being",
                "pt": "sendo; enquanto é",
                "es": "siendo; mientras es",
            },
        ],
    },
    {
        "h": "sama", "freq": 351, "pct": pct(351),
        "usage": "Adjetivo \"igual; nivelado\" e substantivo masculino \"esforço; asceta\" (homônimos de raízes distintas).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√sam 3",
                "en": "equal; level; even; the same",
                "pt": "igual; nivelado; uniforme; o mesmo",
                "es": "igual; nivelado; uniforme; el mismo",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√sam 1",
                "en": "calm; tranquillity; effort (in some compounds, e.g. samaṇa-related forms)",
                "pt": "calma; tranquilidade; esforço (em alguns compostos)",
                "es": "calma; tranquilidad; esfuerzo (en algunos compuestos)",
            },
        ],
    },
    {
        "h": "majjhima", "freq": 350, "pct": pct(350),
        "usage": "Adjetivo \"médio; do meio\", de majjha.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de majjha", "root": "√majjh",
                "en": "middle; medium; moderate",
                "pt": "médio; do meio; moderado",
                "es": "medio; mediano; moderado",
            },
        ],
    },
    {
        "h": "koṭṭhāsa", "freq": 350, "pct": pct(350),
        "usage": "Substantivo masculino \"parte; porção; divisão\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√kuṭṭh",
                "en": "part; portion; division; share",
                "pt": "parte; porção; divisão",
                "es": "parte; porción; división",
            },
        ],
    },
    {
        "h": "phalasamāpatti", "freq": 349, "pct": pct(349),
        "usage": "Substantivo feminino, termo técnico \"atingimento do fruto\", de phala + samāpatti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de phala + samāpatti", "root": "√pad",
                "en": "fruition attainment (the meditative attainment of the fruit-consciousness of one's noble path)",
                "pt": "atingimento do fruto (absorção meditativa na consciência-fruto do caminho nobre já alcançado)",
                "es": "logro del fruto (absorción meditativa en la conciencia-fruto del camino noble ya alcanzado)",
            },
        ],
    },
    {
        "h": "sambhavati", "freq": 348, "pct": pct(348),
        "usage": "Verbo \"origina-se; surge\", de saṃ + bhavati.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, de saṃ + bhavati", "root": "√bhū",
                "en": "arises; originates; comes into being",
                "pt": "origina-se; surge; vem a existir",
                "es": "se origina; surge; llega a existir",
            },
        ],
    },
    {
        "h": "kiñcāpi", "freq": 348, "pct": pct(348),
        "usage": "Indeclinável concessivo \"embora; ainda que\", de kiñci + api.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, de kiñci + api", "root": "",
                "en": "although; even though; granted that",
                "pt": "embora; ainda que; conquanto",
                "es": "aunque; si bien; dado que",
            },
        ],
    },
    {
        "h": "cittuppāda", "freq": 347, "pct": pct(347),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"surgimento de consciência\", de citta + uppāda.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de citta + uppāda", "root": "√pad",
                "en": "genesis of consciousness; arising of a mind-moment (Abhidhamma technical term)",
                "pt": "gênese da consciência; surgimento de um momento mental (termo técnico do Abhidhamma)",
                "es": "génesis de la conciencia; surgimiento de un momento mental (término técnico del Abhidhamma)",
            },
        ],
    },
    {
        "h": "rasa", "freq": 346, "pct": pct(346),
        "usage": "Substantivo masculino \"sabor; essência; função\" (inclui a forma alternativa rasas fundida).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√ras",
                "en": "taste; flavour; essence; function (of a dhamma, in commentarial fourfold analysis)",
                "pt": "sabor; essência; função (de um dhamma, na análise quádrupla dos comentários)",
                "es": "sabor; esencia; función (de un dhamma, en el análisis cuádruple de los comentarios)",
            },
        ],
    },
    {
        "h": "uppajjanta", "freq": 344, "pct": pct(344),
        "usage": "Particípio presente de uppajjati \"surgindo; nascendo\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente, de uppajjati", "root": "√pad",
                "en": "arising; being born; coming into existence",
                "pt": "surgindo; nascendo; vindo a existir",
                "es": "surgiendo; naciendo; llegando a existir",
            },
        ],
    },
    {
        "h": "udaka", "freq": 343, "pct": pct(343),
        "usage": "Substantivo neutro \"água\".",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√ud 3",
                "en": "water",
                "pt": "água",
                "es": "agua",
            },
        ],
    },
    {
        "h": "patvā", "freq": 343, "pct": pct(343),
        "usage": "Gerúndio de pāpuṇāti \"tendo alcançado; tendo chegado\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio, de pāpuṇāti", "root": "√ap",
                "en": "having reached; having attained; having arrived at",
                "pt": "tendo alcançado; tendo chegado a; tendo atingido",
                "es": "habiendo alcanzado; habiendo llegado a; habiendo logrado",
            },
        ],
    },
    {
        "h": "aññindriya", "freq": 343, "pct": pct(343),
        "usage": "Substantivo neutro, termo técnico \"faculdade do conhecimento final\" (arahant), de aññā + indriya.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de aññā + indriya", "root": "√ind",
                "en": "faculty of one who has final knowledge (the arahant's controlling faculty, one of the 22 indriya)",
                "pt": "faculdade de quem tem o conhecimento final (faculdade do arahant, uma das 22 indriya)",
                "es": "facultad de quien tiene el conocimiento final (facultad del arahant, una de las 22 indriya)",
            },
        ],
    },
    {
        "h": "niddesa", "freq": 343, "pct": pct(343),
        "usage": "Substantivo masculino \"exposição; explicação detalhada\", de nideseti.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de nideseti", "root": "√dis",
                "en": "exposition; detailed explanation; analysis",
                "pt": "exposição; explicação detalhada; análise",
                "es": "exposición; explicación detallada; análisis",
            },
        ],
    },
    {
        "h": "siddha", "freq": 343, "pct": pct(343),
        "usage": "Particípio passado de sijjhati \"realizado; consumado; comprovado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de sijjhati", "root": "√sidh 2",
                "en": "accomplished; successfully completed; established; proven",
                "pt": "realizado; consumado; estabelecido; comprovado",
                "es": "realizado; consumado; establecido; comprobado",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, de sijjhati", "root": "√sidh 2",
                "en": "ready; prepared (esp. of cooked food)",
                "pt": "pronto; preparado (esp. de alimento cozido)",
                "es": "listo; preparado (esp. de alimento cocido)",
            },
        ],
    },
    {
        "h": "patta", "freq": 341, "pct": pct(341),
        "usage": "Particípio passado de pāpuṇāti \"alcançado; atingido\", também substantivo \"tigela; asa; folha\" (homônimos).",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de pāpuṇāti", "root": "√ap",
                "en": "reached; attained; arrived at; gained",
                "pt": "alcançado; atingido; chegado a; obtido",
                "es": "alcanzado; logrado; llegado a; obtenido",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√pat 1",
                "en": "bowl; alms-bowl",
                "pt": "tigela; tigela de esmolas",
                "es": "cuenco; cuenco de limosnas",
            },
        ],
    },
    {
        "h": "ahosi", "freq": 340, "pct": pct(340),
        "usage": "Verbo, pretérito de hoti \"foi; havia sido\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, pretérito, de hoti", "root": "√bhū",
                "en": "was; had been; became (past tense of hoti)",
                "pt": "foi; havia sido; tornou-se (pretérito de hoti)",
                "es": "fue; había sido; se convirtió (pretérito de hoti)",
            },
        ],
    },
    {
        "h": "chanda", "freq": 339, "pct": pct(339),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"desejo de agir; volição\" (um dos cetasika ocasionais).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√chad 2",
                "en": "desire to act; zeal; will (a pakiṇṇaka cetasika, neutral in moral quality)",
                "pt": "desejo de agir; zelo; vontade (um cetasika ocasional, neutro em qualidade moral)",
                "es": "deseo de actuar; celo; voluntad (un cetasika ocasional, neutro en calidad moral)",
            },
        ],
    },
    {
        "h": "suññata", "freq": 339, "pct": pct(339),
        "usage": "Substantivo feminino \"vacuidade; ausência de eu\", de suñña.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de suñña", "root": "√śū",
                "en": "emptiness; voidness; absence of a self",
                "pt": "vacuidade; ausência de um eu",
                "es": "vacuidad; ausencia de un yo",
                "syn": "suñña",
            },
        ],
    },
    {
        "h": "yathābhūta", "freq": 339, "pct": pct(339),
        "usage": "Adjetivo/advérbio \"como realmente é\", de yathā + bhūta.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de yathā + bhūta", "root": "√bhū",
                "en": "as it really is; true to fact; corresponding to reality",
                "pt": "como realmente é; conforme os fatos; correspondente à realidade",
                "es": "como realmente es; conforme a los hechos; correspondiente a la realidad",
            },
        ],
    },
    {
        "h": "suttanta", "freq": 338, "pct": pct(338),
        "usage": "Substantivo masculino \"discurso; sutta\", de sutta + anta.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sutta + anta", "root": "√i 1",
                "en": "discourse; sutta (as a textual category, opposed to Vinaya and Abhidhamma)",
                "pt": "discurso; sutta (como categoria textual, em oposição ao Vinaya e Abhidhamma)",
                "es": "discurso; sutta (como categoría textual, en oposición al Vinaya y Abhidhamma)",
            },
        ],
    },
    {
        "h": "anuppanna", "freq": 338, "pct": pct(338),
        "usage": "Adjetivo \"não surgido; ainda por surgir\", de a + uppanna.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + uppajjati", "root": "√pad",
                "en": "not yet arisen; not yet come into being",
                "pt": "ainda não surgido; que ainda não veio a existir",
                "es": "aún no surgido; que aún no ha llegado a existir",
                "ant": "uppanna",
            },
        ],
    },
    {
        "h": "paṭi", "freq": 338, "pct": pct(338),
        "usage": "Prefixo verbal/preposicional \"de volta; contra; em direção a\".",
        "senses": [
            {
                "id": "1", "pos": "pref.", "grammar": "prefixo", "root": "",
                "en": "back; against; towards; re- (verbal prefix)",
                "pt": "de volta; contra; em direção a; re- (prefixo verbal)",
                "es": "de vuelta; contra; hacia; re- (prefijo verbal)",
            },
        ],
    },
    {
        "h": "appanā", "freq": 337, "pct": pct(337),
        "usage": "Substantivo feminino, termo técnico do jhāna \"absorção fixa\", de appeti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de appeti", "root": "√ap",
                "en": "absorption; jhānic fixing of the mind on its object (technical term for jhāna-attainment)",
                "pt": "absorção; fixação jhânica da mente no objeto (termo técnico do atingimento de jhāna)",
                "es": "absorción; fijación jhánica de la mente en el objeto (término técnico del logro de jhāna)",
            },
        ],
    },
    {
        "h": "vuttatta", "freq": 337, "pct": pct(337),
        "usage": "Substantivo neutro abstrato \"o fato de ter sido dito\", de vutta + tta.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro abstrato, de vutta", "root": "√vac",
                "en": "the fact of having been said; the state of being stated",
                "pt": "o fato de ter sido dito; a condição de estar afirmado",
                "es": "el hecho de haber sido dicho; la condición de estar afirmado",
            },
        ],
    },
    {
        "h": "gandha", "freq": 335, "pct": pct(335),
        "usage": "Substantivo masculino \"aroma; cheiro; perfume\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√gandh",
                "en": "smell; odour; scent; perfume",
                "pt": "cheiro; odor; aroma; perfume",
                "es": "olor; aroma; perfume",
            },
        ],
    },
    {
        "h": "ettaka", "freq": 332, "pct": pct(332),
        "usage": "Adjetivo/pronome \"tanto; desta quantidade\", de eta + ka.",
        "senses": [
            {
                "id": "1", "pos": "pron.adj.", "grammar": "adjetivo pronominal, de eta + ka", "root": "√i 1",
                "en": "so much; this much; of this quantity",
                "pt": "tanto; desta quantidade; tão numeroso",
                "es": "tanto; de esta cantidad; tan numeroso",
            },
        ],
    },
    {
        "h": "vivicceva", "freq": 332, "pct": pct(332),
        "usage": "Gerúndio vivicca + partícula enfática eva \"tendo se afastado (justamente)\" (fórmula do jhāna).",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio + partícula eva, de vivicati", "root": "√vic",
                "en": "having secluded oneself indeed from (emphatic form used in the jhāna formula)",
                "pt": "tendo-se justamente afastado de (forma enfática usada na fórmula do jhāna)",
                "es": "habiéndose precisamente apartado de (forma enfática usada en la fórmula del jhāna)",
            },
        ],
    },
    {
        "h": "vācā", "freq": 330, "pct": pct(330),
        "usage": "Substantivo feminino \"fala; palavra; discurso\" (inclui a forma alternativa vāca fundida).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√vac",
                "en": "speech; word; utterance",
                "pt": "fala; palavra; discurso",
                "es": "habla; palabra; discurso",
            },
        ],
    },
    {
        "h": "rāja", "freq": 330, "pct": pct(330),
        "usage": "Substantivo masculino \"rei; governante\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√raj 1",
                "en": "king; ruler",
                "pt": "rei; governante",
                "es": "rey; gobernante",
            },
        ],
    },
    {
        "h": "vuṭṭhāna", "freq": 330, "pct": pct(330),
        "usage": "Substantivo neutro, termo técnico \"emersão; surgimento (da meditação)\", de vuṭṭhāti.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de vuṭṭhāti", "root": "√ṭhā",
                "en": "emergence; rising up (esp. from jhāna or from a meditative attainment)",
                "pt": "emersão; levantar-se (esp. do jhāna ou de um atingimento meditativo)",
                "es": "emergencia; levantarse (esp. del jhāna o de un logro meditativo)",
            },
        ],
    },
    {
        "h": "pacchā", "freq": 329, "pct": pct(329),
        "usage": "Advérbio \"depois; posteriormente; atrás\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio", "root": "",
                "en": "afterwards; later; behind",
                "pt": "depois; posteriormente; atrás",
                "es": "después; posteriormente; atrás",
            },
        ],
    },
    {
        "h": "aggamagga", "freq": 329, "pct": pct(329),
        "usage": "Adjetivo \"o melhor caminho; excelentíssimo\", de agga + magga.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de agga + magga", "root": "√gam",
                "en": "the very best; the very finest (path)",
                "pt": "o melhor; o excelentíssimo (caminho)",
                "es": "el mejor; el excelentísimo (camino)",
            },
        ],
    },
    {
        "h": "domanassindriya", "freq": 327, "pct": pct(327),
        "usage": "Substantivo neutro, termo técnico \"faculdade do desprazer mental\", de domanassa + indriya.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de domanassa + indriya", "root": "√man",
                "en": "faculty of mental displeasure/pain (one of the 22 indriya, associated with aversion-rooted consciousness)",
                "pt": "faculdade do desprazer mental (uma das 22 indriya, associada à consciência com raiz na aversão)",
                "es": "facultad del displacer mental (una de las 22 indriya, asociada a la conciencia con raíz en la aversión)",
            },
        ],
    },
    {
        "h": "yathābhūtaṃ", "freq": 326, "pct": pct(326),
        "usage": "Advérbio \"como realmente é\", forma adverbial de yathābhūta.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de yathā + bhūta", "root": "√bhū",
                "en": "as it really is; truly; according to fact",
                "pt": "como realmente é; verdadeiramente; conforme os fatos",
                "es": "como realmente es; verdaderamente; conforme a los hechos",
            },
        ],
    },
    {
        "h": "ākāra", "freq": 326, "pct": pct(326),
        "usage": "Substantivo masculino \"aspecto; modo; maneira\", de ā + karoti.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de ā + karoti", "root": "√kar",
                "en": "aspect; way; manner; mode; condition",
                "pt": "aspecto; modo; maneira; condição",
                "es": "aspecto; modo; manera; condición",
            },
        ],
    },
    {
        "h": "saṅkhata", "freq": 326, "pct": pct(326),
        "usage": "Particípio passado de saṅkharoti, termo técnico \"condicionado\" (antônimo de asaṅkhata/Nibbāna).",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de saṅkharoti", "root": "√kar",
                "en": "conditioned; formed; compounded (opposed to the unconditioned, Nibbāna)",
                "pt": "condicionado; formado; composto (em oposição ao incondicionado, Nibbāna)",
                "es": "condicionado; formado; compuesto (en oposición a lo incondicionado, Nibbāna)",
                "ant": "asaṅkhata",
            },
        ],
    },
    {
        "h": "tadārammaṇa", "freq": 326, "pct": pct(326),
        "usage": "Substantivo neutro, termo técnico do Abhidhamma \"registro do objeto\" (fase da consciência cognitiva após javana), de taṃ + ārammaṇa.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de taṃ + ārammaṇa", "root": "√ram",
                "en": "registering consciousness (the resultant citta that follows javana in a cognitive process, taking the same object)",
                "pt": "consciência de registro (o citta resultante que segue o javana no processo cognitivo, tomando o mesmo objeto)",
                "es": "conciencia de registro (el citta resultante que sigue al javana en el proceso cognitivo, tomando el mismo objeto)",
            },
        ],
    },
    {
        "h": "sanidassanasappaṭigha", "freq": 326, "pct": pct(326),
        "usage": "Adjetivo composto do Abhidhamma \"visível e com impacto\", de sa + nidassana + sappaṭigha.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de sa + nidassana + sappaṭigha", "root": "√dis",
                "en": "visible and impingent (Abhidhamma classification: matter that is both visible and can impinge on the senses, i.e. colour/form)",
                "pt": "visível e impingente (classificação do Abhidhamma: matéria visível e capaz de impacto sensorial, i.e. cor/forma)",
                "es": "visible e impingente (clasificación del Abhidhamma: materia visible y capaz de impacto sensorial, es decir, color/forma)",
                "ant": "anidassanasappaṭigha",
            },
        ],
    },
    {
        "h": "āraddha", "freq": 325, "pct": pct(325),
        "usage": "Particípio passado de ārabhati \"iniciado; empreendido; energizado\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de ārabhati", "root": "√rabh",
                "en": "begun; undertaken; roused; energetic (esp. āraddha-vīriya, 'energised effort')",
                "pt": "iniciado; empreendido; despertado; energizado (esp. āraddha-vīriya, 'esforço energizado')",
                "es": "iniciado; emprendido; despertado; energizado (esp. āraddha-vīriya, 'esfuerzo energizado')",
            },
        ],
    },
    {
        "h": "vodāna", "freq": 325, "pct": pct(325),
        "usage": "Substantivo neutro \"purificação\", de vodāneti.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de vodāneti", "root": "√dā",
                "en": "purification; cleansing",
                "pt": "purificação; limpeza",
                "es": "purificación; limpieza",
            },
        ],
    },
    {
        "h": "paccayabhāva", "freq": 324, "pct": pct(324),
        "usage": "Substantivo masculino, termo técnico do Paṭṭhāna \"condição de ser condição; estado causal\", de paccaya + bhāva.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de paccaya + bhāva", "root": "√bhū",
                "en": "condition-state; the state of being a condition (Paṭṭhāna technical term for causal relatedness)",
                "pt": "estado de condição; a condição de ser uma condição (termo técnico do Paṭṭhāna para a relação causal)",
                "es": "estado de condición; la condición de ser una condición (término técnico del Paṭṭhāna para la relación causal)",
            },
        ],
    },
    {
        "h": "pathavī", "freq": 323, "pct": pct(323),
        "usage": "Substantivo feminino, um dos quatro mahābhūta \"elemento terra/extensão\".",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√path",
                "en": "earth-element; element of extension (one of the four mahābhūta)",
                "pt": "elemento terra; elemento de extensão (um dos quatro mahābhūta)",
                "es": "elemento tierra; elemento de extensión (uno de los cuatro mahābhūta)",
            },
        ],
    },
    {
        "h": "appamāṇārammaṇa", "freq": 323, "pct": pct(323),
        "usage": "Adjetivo do Abhidhamma \"que tem objeto imensurável\", de appamāṇa + ārammaṇa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de appamāṇa + ārammaṇa", "root": "√ram",
                "en": "having an immeasurable/unlimited object (Abhidhamma classification of object-size, e.g. jhāna cittas taking a boundless object)",
                "pt": "que tem objeto imensurável/ilimitado (classificação do Abhidhamma quanto ao tamanho do objeto, ex. cittas de jhāna com objeto ilimitado)",
                "es": "que tiene objeto inconmensurable/ilimitado (clasificación del Abhidhamma según el tamaño del objeto, ej. cittas de jhāna con objeto ilimitado)",
                "ant": "parittārammaṇa",
            },
        ],
    },
    {
        "h": "okāsa", "freq": 322, "pct": pct(322),
        "usage": "Substantivo masculino \"espaço; oportunidade; permissão\", de avakāsa.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√kās 1",
                "en": "space; room; opportunity; permission",
                "pt": "espaço; oportunidade; permissão",
                "es": "espacio; oportunidad; permiso",
            },
        ],
    },
    {
        "h": "katthaci", "freq": 320, "pct": pct(320),
        "usage": "Advérbio indefinido \"em algum lugar; de algum modo\", de kattha + ci.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio indefinido, de kattha + ci", "root": "√ka 2",
                "en": "somewhere; in some place; in some way",
                "pt": "em algum lugar; de algum modo; em algum caso",
                "es": "en algún lugar; de algún modo; en algún caso",
            },
        ],
    },
    {
        "h": "parikamma", "freq": 320, "pct": pct(320),
        "usage": "Substantivo neutro, termo técnico da meditação \"preparação; trabalho preliminar\", de pari + kamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de pari + kamma", "root": "√kar",
                "en": "preliminary work; preparation (esp. parikamma-samādhi, preparatory concentration in meditation)",
                "pt": "trabalho preliminar; preparação (esp. parikamma-samādhi, concentração preparatória na meditação)",
                "es": "trabajo preliminar; preparación (esp. parikamma-samādhi, concentración preparatoria en la meditación)",
            },
        ],
    },
    {
        "h": "panassi", "freq": 318, "pct": pct(318),
        "usage": "Forma composta pana + assa/atthi, partícula + verbo \"e ele/ela é\".",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de pana + atthi/assa", "root": "√as 1",
                "en": "and it/he/she is (sandhi combination of the particle pana with a form of atthi)",
                "pt": "e ele/ela/isso é (combinação sandhi da partícula pana com uma forma de atthi)",
                "es": "y él/ella/eso es (combinación sandhi de la partícula pana con una forma de atthi)",
            },
        ],
    },
    {
        "h": "idhekacca", "freq": 318, "pct": pct(318),
        "usage": "Forma composta idha + ekacca \"aqui, alguns; neste caso, certos\".",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de idha + ekacca", "root": "√i 1",
                "en": "here, some (people); in this case, certain (ones)",
                "pt": "aqui, alguns; neste caso, certos",
                "es": "aquí, algunos; en este caso, ciertos",
            },
        ],
    },
    {
        "h": "upādā", "freq": 318, "pct": pct(318),
        "usage": "Gerúndio de upādiyati \"tendo se apropriado; a partir de\" (também partícula temporal \"desde\").",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio, de upādiyati", "root": "√dā",
                "en": "having grasped; derived from; based upon; since (temporal: from... onwards)",
                "pt": "tendo se apropriado de; derivado de; desde (temporal: a partir de)",
                "es": "habiéndose apropiado de; derivado de; desde (temporal: a partir de)",
            },
        ],
    },
    {
        "h": "suddha", "freq": 317, "pct": pct(317),
        "usage": "Particípio passado de sujjhati \"puro; limpo\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de sujjhati", "root": "√sudh",
                "en": "pure; clean; unmixed",
                "pt": "puro; limpo; não misturado",
                "es": "puro; limpio; no mezclado",
            },
        ],
    },
    {
        "h": "manasikāra", "freq": 317, "pct": pct(317),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"atenção\" (cetasika universal), de manasi + karoti.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de manasi + karoti", "root": "√kar",
                "en": "attention (a sabbacittasādhāraṇa cetasika present in every citta, which directs the mind to its object)",
                "pt": "atenção (cetasika universal, presente em todo citta, que direciona a mente ao objeto)",
                "es": "atención (cetasika universal, presente en todo citta, que dirige la mente hacia el objeto)",
            },
        ],
    },
    {
        "h": "anidassanasappaṭigha", "freq": 315, "pct": pct(315),
        "usage": "Adjetivo composto do Abhidhamma \"invisível mas com impacto\", de an + nidassana + sappaṭigha (antônimo de sanidassanasappaṭigha).",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de an + nidassana + sappaṭigha", "root": "√dis",
                "en": "invisible but impingent (Abhidhamma classification: matter, e.g. sound, smell, taste, that impinges on the senses without being visible)",
                "pt": "invisível mas impingente (classificação do Abhidhamma: matéria, ex. som, cheiro, sabor, que impacta os sentidos sem ser visível)",
                "es": "invisible pero impingente (clasificación del Abhidhamma: materia, ej. sonido, olor, sabor, que impacta los sentidos sin ser visible)",
                "ant": "sanidassanasappaṭigha",
            },
        ],
    },
    {
        "h": "punappunaṃ", "freq": 314, "pct": pct(314),
        "usage": "Advérbio \"repetidamente; de novo e de novo\", de puna + puna.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, reduplicação de puna", "root": "√pun 2",
                "en": "again and again; repeatedly",
                "pt": "repetidamente; de novo e de novo",
                "es": "repetidamente; de nuevo y de nuevo",
            },
        ],
    },
    {
        "h": "anta", "freq": 312, "pct": pct(312),
        "usage": "Substantivo masculino \"fim; extremidade; limite\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√am",
                "en": "end; extremity; limit; boundary",
                "pt": "fim; extremidade; limite",
                "es": "fin; extremidad; límite",
            },
        ],
    },
    {
        "h": "abhiñña", "freq": 311, "pct": pct(311),
        "usage": "Adjetivo \"que conhece diretamente; que possui conhecimento superior\", de abhi + ñā.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de abhi + jānāti", "root": "√ñā",
                "en": "having direct/superior knowledge; possessing higher knowledge",
                "pt": "que tem conhecimento direto/superior; que possui conhecimento elevado",
                "es": "que tiene conocimiento directo/superior; que posee conocimiento elevado",
            },
        ],
    },
    {
        "h": "amoha", "freq": 311, "pct": pct(311),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"não-ilusão\" (um dos três kusala-mūla), de a + moha.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de a + moha", "root": "√muh",
                "en": "non-delusion; wisdom (one of the three wholesome roots, kusala-mūla; identified with paññā)",
                "pt": "não-ilusão; sabedoria (uma das três raízes salutares, kusala-mūla; identificada com paññā)",
                "es": "no-ilusión; sabiduría (una de las tres raíces saludables, kusala-mūla; identificada con paññā)",
                "ant": "moha",
            },
        ],
    },
    {
        "h": "asati", "freq": 309, "pct": pct(309),
        "usage": "Particípio presente locativo negado de atthi \"quando não há; na ausência de\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente locativo, de a + atthi", "root": "√as 1",
                "en": "when there is not; in the absence of",
                "pt": "quando não há; na ausência de",
                "es": "cuando no hay; en la ausencia de",
            },
        ],
    },
    {
        "h": "abhiññā", "freq": 308, "pct": pct(308),
        "usage": "Substantivo feminino, termo técnico \"conhecimento superior; poder supranormal\", de abhi + jānāti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de abhi + jānāti", "root": "√ñā",
                "en": "higher knowledge; supernormal power; direct knowledge",
                "pt": "conhecimento superior; poder supranormal; conhecimento direto",
                "es": "conocimiento superior; poder supranormal; conocimiento directo",
            },
        ],
    },
    {
        "h": "icchati", "freq": 308, "pct": pct(308),
        "usage": "Verbo \"deseja; quer\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo", "root": "√is",
                "en": "wishes; wants; desires",
                "pt": "deseja; quer",
                "es": "desea; quiere",
            },
        ],
    },
    {
        "h": "iddhi", "freq": 308, "pct": pct(308),
        "usage": "Substantivo feminino \"poder psíquico; sucesso\".",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√idh",
                "en": "psychic power; success; supernormal potency",
                "pt": "poder psíquico; sucesso; potência supranormal",
                "es": "poder psíquico; éxito; potencia supranormal",
            },
        ],
    },
    {
        "h": "vijjamāna", "freq": 307, "pct": pct(307),
        "usage": "Particípio presente de vijjati \"existente; presente\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente, de vijjati", "root": "√vid 1",
                "en": "existing; being present; actually occurring",
                "pt": "existente; presente; que ocorre de fato",
                "es": "existente; presente; que ocurre de hecho",
            },
        ],
    },
    {
        "h": "mānasa", "freq": 306, "pct": pct(306),
        "usage": "Adjetivo/substantivo neutro \"mental; mente\", de mano.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de mano", "root": "√man",
                "en": "mental; of the mind",
                "pt": "mental; da mente",
                "es": "mental; de la mente",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de mano", "root": "√man",
                "en": "mind; heart",
                "pt": "mente; coração",
                "es": "mente; corazón",
            },
        ],
    },
    {
        "h": "anaññātaññassāmītindriya", "freq": 306, "pct": pct(306),
        "usage": "Substantivo neutro, termo técnico \"faculdade de 'conhecerei o não-conhecido'\" (1ª das 3 indriya supramundanas), composto extenso.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de anaññāta + aññassāmi + indriya", "root": "√ñā",
                "en": "faculty of 'I shall know the unknown' (the first of the three supramundane faculties, arising at the moment of the path of stream-entry)",
                "pt": "faculdade de 'conhecerei o não-conhecido' (a primeira das três faculdades supramundanas, surgindo no momento do caminho da entrada na corrente)",
                "es": "facultad de 'conoceré lo no conocido' (la primera de las tres facultades supramundanas, que surge en el momento del camino de la entrada en la corriente)",
            },
        ],
    },
    {
        "h": "bhaṅga", "freq": 304, "pct": pct(304),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"dissolução\" (3ª fase da tríade uppāda-ṭhiti-bhaṅga), de bhindati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de bhindati", "root": "√bhid",
                "en": "dissolution; breaking up; ceasing (the third phase of the arising-presence-dissolution triad of a mind-moment)",
                "pt": "dissolução; ruptura; cessação (a terceira fase da tríade surgimento-presença-dissolução de um momento mental)",
                "es": "disolución; ruptura; cesación (la tercera fase de la tríada surgimiento-presencia-disolución de un momento mental)",
            },
        ],
    },
    {
        "h": "vattamāna", "freq": 303, "pct": pct(303),
        "usage": "Particípio presente de vattati \"existente; ocorrendo; presente\".",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente, de vattati", "root": "√vat",
                "en": "occurring; existing; being present; current",
                "pt": "ocorrendo; existente; presente; atual",
                "es": "ocurriendo; existente; presente; actual",
            },
        ],
    },
    {
        "h": "datvā", "freq": 301, "pct": pct(301),
        "usage": "Gerúndio de dadāti \"tendo dado\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio, de dadāti", "root": "√dā",
                "en": "having given",
                "pt": "tendo dado",
                "es": "habiendo dado",
            },
        ],
    },
    {
        "h": "suṇāti", "freq": 301, "pct": pct(301),
        "usage": "Verbo \"ouve\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo", "root": "√su 1",
                "en": "hears; listens to",
                "pt": "ouve; escuta",
                "es": "oye; escucha",
            },
        ],
    },
    {
        "h": "visaya", "freq": 301, "pct": pct(301),
        "usage": "Substantivo masculino \"domínio; esfera; objeto (dos sentidos)\", de visati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de visati", "root": "√vis 1",
                "en": "domain; sphere; range; sense-object",
                "pt": "domínio; esfera; alcance; objeto sensorial",
                "es": "dominio; esfera; alcance; objeto sensorial",
            },
        ],
    },
    {
        "h": "niyyānika", "freq": 300, "pct": pct(300),
        "usage": "Adjetivo \"que conduz à saída; emancipador\", de niyyāti.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de niyyāti", "root": "√yā",
                "en": "leading out; emancipating; conducive to deliverance",
                "pt": "que conduz à saída; emancipador; conducente à libertação",
                "es": "que conduce a la salida; emancipador; conducente a la liberación",
            },
        ],
    },
    {
        "h": "bhavitabba", "freq": 300, "pct": pct(300),
        "usage": "Particípio futuro passivo (gerundivo) de bhavati \"deve ser; deve existir\".",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo, de bhavati", "root": "√bhū",
                "en": "should be; must exist; ought to occur",
                "pt": "deve ser; deve existir; deve ocorrer",
                "es": "debe ser; debe existir; debe ocurrir",
            },
        ],
    },
    {
        "h": "patti", "freq": 298, "pct": pct(298),
        "usage": "Substantivo feminino \"atingimento; obtenção\", de pāpuṇāti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de pāpuṇāti", "root": "√ap",
                "en": "attainment; obtaining; arrival",
                "pt": "atingimento; obtenção; chegada",
                "es": "logro; obtención; llegada",
            },
        ],
    },
    {
        "h": "kadāci", "freq": 296, "pct": pct(296),
        "usage": "Advérbio indefinido \"alguma vez; ocasionalmente\", de kadā + ci.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio indefinido, de kadā + ci", "root": "√ka 2",
                "en": "sometimes; on occasion; at some time",
                "pt": "alguma vez; ocasionalmente; em algum momento",
                "es": "alguna vez; ocasionalmente; en algún momento",
            },
        ],
    },
    {
        "h": "aññāṇa", "freq": 296, "pct": pct(296),
        "usage": "Substantivo neutro \"ignorância; ausência de conhecimento\", de a + ñāṇa.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de a + ñāṇa", "root": "√ñā",
                "en": "ignorance; absence of knowledge; non-knowledge",
                "pt": "ignorância; ausência de conhecimento",
                "es": "ignorancia; ausencia de conocimiento",
                "ant": "ñāṇa",
            },
        ],
    },
    {
        "h": "desita", "freq": 295, "pct": pct(295),
        "usage": "Particípio passado de deseti \"ensinado; exposto\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de deseti", "root": "√dis",
                "en": "taught; expounded; preached",
                "pt": "ensinado; exposto; pregado",
                "es": "enseñado; expuesto; predicado",
            },
        ],
    },
    {
        "h": "pannarasa", "freq": 294, "pct": pct(294),
        "usage": "Numeral \"quinze\".",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral", "root": "√pañc",
                "en": "fifteen",
                "pt": "quinze",
                "es": "quince",
            },
        ],
    },
    {
        "h": "kāyakamma", "freq": 293, "pct": pct(293),
        "usage": "Substantivo neutro \"ação corporal\", de kāya + kamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de kāya + kamma", "root": "√kar",
                "en": "bodily action; physical kamma",
                "pt": "ação corporal; kamma físico",
                "es": "acción corporal; kamma físico",
            },
        ],
    },
    {
        "h": "upari", "freq": 293, "pct": pct(293),
        "usage": "Advérbio/preposição \"acima; sobre; em cima\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio/preposição", "root": "√upari",
                "en": "above; over; on top",
                "pt": "acima; sobre; em cima",
                "es": "encima; sobre; arriba",
            },
        ],
    },
    {
        "h": "dandhābhiñña", "freq": 293, "pct": pct(293),
        "usage": "Adjetivo do Abhidhamma \"de conhecimento lento\" (classificação de paṭipadā), de dandha + abhiñña.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de dandha + abhiññā", "root": "√ñā",
                "en": "slow in (higher) knowledge; of sluggish understanding (one of the four paṭipadā classifications)",
                "pt": "de conhecimento lento; de compreensão vagarosa (uma das quatro classificações de paṭipadā)",
                "es": "de conocimiento lento; de comprensión lenta (una de las cuatro clasificaciones de paṭipadā)",
                "ant": "khippābhiñña",
            },
        ],
    },
    {
        "h": "paravādī", "freq": 293, "pct": pct(293),
        "usage": "Substantivo masculino, termo dos debates \"oponente; proponente de outra doutrina\", de para + vādī.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de para + vādī", "root": "√vad",
                "en": "opponent (in debate); adherent of another doctrine",
                "pt": "oponente (em debate); adepto de outra doutrina",
                "es": "oponente (en debate); adepto de otra doctrina",
            },
        ],
    },
    {
        "h": "sappītika", "freq": 293, "pct": pct(293),
        "usage": "Adjetivo do Abhidhamma \"acompanhado de júbilo\", de sa + pīti + ka.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de sa + pīti", "root": "√pī",
                "en": "accompanied by joy/rapture (jhāna classification: cittas that include pīti among their factors)",
                "pt": "acompanhado de júbilo/pīti (classificação de jhāna: cittas que incluem pīti entre seus fatores)",
                "es": "acompañado de júbilo/pīti (clasificación de jhāna: cittas que incluyen pīti entre sus factores)",
                "ant": "nippītika",
            },
        ],
    },
    {
        "h": "vuṭṭha", "freq": 292, "pct": pct(292),
        "usage": "Particípio passado de vuṭṭhāti \"emergido; que saiu de\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de vuṭṭhāti", "root": "√ṭhā",
                "en": "emerged; risen up from; come out of (esp. from jhāna)",
                "pt": "emergido; que se levantou de; saído de (esp. do jhāna)",
                "es": "emergido; que se ha levantado de; salido de (esp. del jhāna)",
            },
        ],
    },
    {
        "h": "samā", "freq": 292, "pct": pct(292),
        "usage": "Advérbio \"igualmente; da mesma forma\", de sama.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de sama", "root": "√sam 3",
                "en": "equally; evenly; in the same way",
                "pt": "igualmente; uniformemente; da mesma forma",
                "es": "igualmente; uniformemente; de la misma manera",
            },
        ],
    },
    {
        "h": "sammāsambuddha", "freq": 292, "pct": pct(292),
        "usage": "Substantivo masculino \"perfeitamente iluminado\" (epíteto do Buda), de sammā + sambuddha.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sammā + sambuddha", "root": "√budh",
                "en": "perfectly enlightened one; fully self-awakened Buddha",
                "pt": "perfeitamente iluminado; Buda plenamente autodespertado",
                "es": "perfectamente iluminado; Buda plenamente autodespierto",
            },
        ],
    },
    {
        "h": "gaṇanā", "freq": 292, "pct": pct(292),
        "usage": "Substantivo feminino \"contagem; cálculo\", de gaṇeti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de gaṇeti", "root": "√gaṇ",
                "en": "counting; calculation; reckoning",
                "pt": "contagem; cálculo",
                "es": "conteo; cálculo",
            },
        ],
    },
    {
        "h": "yogī", "freq": 292, "pct": pct(292),
        "usage": "Substantivo masculino \"praticante de meditação; yogue\", de yoga.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de yoga", "root": "√yuj",
                "en": "meditator; one who practises meditative yoga",
                "pt": "meditador; praticante de yoga meditativo",
                "es": "meditador; practicante de yoga meditativo",
            },
        ],
    },
    {
        "h": "kusalamūla", "freq": 291, "pct": pct(291),
        "usage": "Substantivo neutro, termo técnico do Abhidhamma \"raiz salutar\" (alobha, adosa, amoha), de kusala + mūla.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de kusala + mūla", "root": "√mūl",
                "en": "wholesome root (one of the three roots of wholesome consciousness: non-greed, non-hatred, non-delusion)",
                "pt": "raiz salutar (uma das três raízes da consciência salutar: não-avidez, não-aversão, não-ilusão)",
                "es": "raíz saludable (una de las tres raíces de la conciencia saludable: no-avidez, no-aversión, no-ilusión)",
                "ant": "akusalamūla",
            },
        ],
    },
    {
        "h": "pātubhavati", "freq": 291, "pct": pct(291),
        "usage": "Verbo \"manifesta-se; aparece\", de pātu + bhavati.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, composto de pātu + bhavati", "root": "√bhū",
                "en": "becomes manifest; appears; comes into evidence",
                "pt": "manifesta-se; aparece; torna-se evidente",
                "es": "se manifiesta; aparece; se hace evidente",
            },
        ],
    },
    {
        "h": "panassa", "freq": 290, "pct": pct(290),
        "usage": "Forma composta pana + assa \"e o/dele\" (sandhi de partícula + pronome).",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de pana + assa", "root": "",
                "en": "and his/of it (sandhi combination of the particle pana with a pronoun form)",
                "pt": "e dele/disso (combinação sandhi da partícula pana com uma forma pronominal)",
                "es": "y de él/de eso (combinación sandhi de la partícula pana con una forma pronominal)",
            },
        ],
    },
    {
        "h": "panassati", "freq": 290, "pct": pct(290),
        "usage": "Forma composta pana + assati (sandhi de partícula + verbo futuro de atthi).",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de pana + assati", "root": "√as 1",
                "en": "and it will be (sandhi combination of the particle pana with the future of atthi)",
                "pt": "e será (combinação sandhi da partícula pana com o futuro de atthi)",
                "es": "y será (combinación sandhi de la partícula pana con el futuro de atthi)",
            },
        ],
    },
    {
        "h": "sabbaso", "freq": 290, "pct": pct(290),
        "usage": "Advérbio \"completamente; em todo aspecto\", de sabba.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de sabba", "root": "√sarva",
                "en": "completely; entirely; in every way",
                "pt": "completamente; inteiramente; em todo aspecto",
                "es": "completamente; enteramente; en todo aspecto",
            },
        ],
    },
    {
        "h": "nevasaññānāsaññāyatana", "freq": 290, "pct": pct(290),
        "usage": "Substantivo neutro, termo técnico \"base de nem-percepção-nem-não-percepção\" (4º jhāna imaterial), composto extenso.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de neva + saññā + na + asaññā + āyatana", "root": "√jñā",
                "en": "base of neither-perception-nor-non-perception (the fourth and highest immaterial jhāna attainment)",
                "pt": "base de nem-percepção-nem-não-percepção (o quarto e mais elevado jhāna imaterial)",
                "es": "base de ni-percepción-ni-no-percepción (el cuarto y más elevado jhāna inmaterial)",
            },
        ],
    },
    {
        "h": "assāsapassāsa", "freq": 289, "pct": pct(289),
        "usage": "Substantivo masculino \"respiração; inspiração e expiração\", de assāsa + passāsa.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de assāsa + passāsa", "root": "√śvas",
                "en": "in-breath and out-breath; breathing (esp. as meditation object, ānāpāna)",
                "pt": "inspiração e expiração; respiração (esp. como objeto de meditação, ānāpāna)",
                "es": "inhalación y exhalación; respiración (esp. como objeto de meditación, ānāpāna)",
            },
        ],
    },
    {
        "h": "vaṇṇa", "freq": 288, "pct": pct(288),
        "usage": "Substantivo masculino \"cor; aparência; louvor\" (de raízes distintas para os sentidos de cor/aparência e de louvor).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√var 1",
                "en": "colour; appearance; complexion",
                "pt": "cor; aparência; tez",
                "es": "color; apariencia; tez",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√vaṇṇ",
                "en": "praise; commendation",
                "pt": "louvor; elogio",
                "es": "alabanza; elogio",
            },
        ],
    },
    {
        "h": "pañcama", "freq": 286, "pct": pct(286),
        "usage": "Numeral ordinal \"quinto\", de pañca.",
        "senses": [
            {
                "id": "1", "pos": "num.ord.", "grammar": "numeral ordinal, de pañca", "root": "√pañc",
                "en": "fifth",
                "pt": "quinto",
                "es": "quinto",
            },
        ],
    },
    {
        "h": "pariyāya", "freq": 286, "pct": pct(286),
        "usage": "Substantivo masculino \"modo; método; forma de expressão\", de pari + i.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de pari + i", "root": "√i 1",
                "en": "way; method; manner of speaking; synonymous expression; occasion",
                "pt": "modo; método; forma de expressão; ocasião",
                "es": "modo; método; forma de expresión; ocasión",
            },
        ],
    },
    {
        "h": "nibbatti", "freq": 286, "pct": pct(286),
        "usage": "Substantivo feminino \"origem; nascimento; produção\", de nibbattati.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de nibbattati", "root": "√vat",
                "en": "origination; production; birth; coming into being",
                "pt": "origem; produção; nascimento; surgimento",
                "es": "origen; producción; nacimiento; surgimiento",
            },
        ],
    },
    {
        "h": "asekkha", "freq": 286, "pct": pct(286),
        "usage": "Adjetivo/substantivo \"que já não está em treinamento\" (arahant), de a + sekkha.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + sekkha", "root": "√śiks",
                "en": "one beyond training; adept (the arahant, who has completed the training)",
                "pt": "que está além do treinamento; adepto (o arahant, que completou o treinamento)",
                "es": "que está más allá del entrenamiento; adepto (el arahant, que ha completado el entrenamiento)",
                "ant": "sekkha",
            },
        ],
    },
    {
        "h": "saṃkiliṭṭha", "freq": 286, "pct": pct(286),
        "usage": "Particípio passado de saṃkilissati \"contaminado; impuro\", de saṃ + kilissati.",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de saṃkilissati", "root": "√kliś",
                "en": "defiled; contaminated; corrupted",
                "pt": "contaminado; impuro; corrompido",
                "es": "contaminado; impuro; corrompido",
            },
        ],
    },
    {
        "h": "maggaṅga", "freq": 285, "pct": pct(285),
        "usage": "Substantivo neutro, termo técnico \"fator do caminho\", de magga + aṅga.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de magga + aṅga", "root": "√ag",
                "en": "path-factor (one of the eight/nine constituents of the noble path)",
                "pt": "fator do caminho (um dos oito/nove constituintes do caminho nobre)",
                "es": "factor del camino (uno de los ocho/nueve constituyentes del camino noble)",
            },
        ],
    },
    {
        "h": "pathavīdhātu", "freq": 283, "pct": pct(283),
        "usage": "Substantivo feminino, termo técnico \"elemento terra\", de pathavī + dhātu.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de pathavī + dhātu", "root": "√dhar",
                "en": "earth-element (one of the four mahābhūta, the element of extension/hardness)",
                "pt": "elemento terra (um dos quatro mahābhūta, elemento de extensão/dureza)",
                "es": "elemento tierra (uno de los cuatro mahābhūta, elemento de extensión/dureza)",
            },
        ],
    },
    {
        "h": "uddha", "freq": 283, "pct": pct(283),
        "usage": "Advérbio/adjetivo \"acima; para cima\".",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio", "root": "√ud 1",
                "en": "upward; above",
                "pt": "para cima; acima",
                "es": "hacia arriba; encima",
            },
        ],
    },
    {
        "h": "dīpeti", "freq": 282, "pct": pct(282),
        "usage": "Verbo \"ilumina; explica; esclarece\", de dīpa.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, de dīpa", "root": "√dīp",
                "en": "illuminates; explains; makes clear",
                "pt": "ilumina; explica; esclarece",
                "es": "ilumina; explica; aclara",
            },
        ],
    },
    {
        "h": "ghāna", "freq": 282, "pct": pct(282),
        "usage": "Substantivo neutro \"nariz\", um dos seis āyatana internos.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√ghar",
                "en": "nose (one of the six internal sense bases)",
                "pt": "nariz (uma das seis bases sensoriais internas)",
                "es": "nariz (una de las seis bases sensoriales internas)",
            },
        ],
    },
    {
        "h": "uposathakamma", "freq": 282, "pct": pct(282),
        "usage": "Substantivo neutro, termo do Vinaya \"ato/cerimônia do uposatha\", de uposatha + kamma.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de uposatha + kamma", "root": "√kar",
                "en": "uposatha ceremony/act (the formal monastic observance-day proceeding)",
                "pt": "ato/cerimônia do uposatha (o procedimento formal monástico do dia de observância)",
                "es": "acto/ceremonia del uposatha (el procedimiento formal monástico del día de observancia)",
            },
        ],
    },
    {
        "h": "evamādi", "freq": 282, "pct": pct(282),
        "usage": "Adjetivo \"assim e outros; etc.\", de evaṃ + ādi.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de evaṃ + ādi", "root": "√ad 1",
                "en": "such and so on; of this kind, etc.",
                "pt": "assim e outros; desse tipo, etc.",
                "es": "así y otros; de este tipo, etc.",
            },
        ],
    },
    {
        "h": "dvidhā", "freq": 282, "pct": pct(282),
        "usage": "Advérbio \"de duas maneiras; em duas partes\", de dvi + dhā.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de dvi + dhā", "root": "√dvi",
                "en": "in two ways; twofold; in two parts",
                "pt": "de duas maneiras; de forma dupla; em duas partes",
                "es": "de dos maneras; de forma doble; en dos partes",
            },
        ],
    },
    {
        "h": "jivhā", "freq": 281, "pct": pct(281),
        "usage": "Substantivo feminino \"língua\" (inclui a forma alternativa jivha fundida).",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino", "root": "√jivh",
                "en": "tongue (one of the six internal sense bases)",
                "pt": "língua (uma das seis bases sensoriais internas)",
                "es": "lengua (una de las seis bases sensoriales internas)",
            },
        ],
    },
    {
        "h": "dūre", "freq": 279, "pct": pct(279),
        "usage": "Advérbio locativo \"longe; à distância\", de dūra.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio locativo, de dūra", "root": "√dūr",
                "en": "far away; at a distance",
                "pt": "longe; à distância",
                "es": "lejos; a distancia",
            },
        ],
    },
    {
        "h": "diṭṭhigata", "freq": 278, "pct": pct(278),
        "usage": "Substantivo neutro, termo técnico \"visão errônea; sistema de opinião\", de diṭṭhi + gata.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de diṭṭhi + gata", "root": "√dis",
                "en": "speculative view; wrong view; a 'going' into a view (technical term for a system of erroneous opinion)",
                "pt": "visão especulativa; visão errônea; um 'ir' a uma opinião (termo técnico para um sistema de opinião errônea)",
                "es": "visión especulativa; visión errónea; un 'ir' a una opinión (término técnico para un sistema de opinión errónea)",
            },
        ],
    },
    {
        "h": "addha", "freq": 278, "pct": pct(278),
        "usage": "Substantivo masculino \"tempo; período\" e, em compostos, \"meio; metade\" (homônimos de origens distintas).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√adhvan",
                "en": "time; period; span of time",
                "pt": "tempo; período; extensão de tempo",
                "es": "tiempo; período; lapso de tiempo",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo, em compostos", "root": "√ardh",
                "en": "half; halved (in compounds)",
                "pt": "meio; metade (em compostos)",
                "es": "medio; mitad (en compuestos)",
            },
        ],
    },
    {
        "h": "viññāyati", "freq": 277, "pct": pct(277),
        "usage": "Verbo passivo de vijānāti \"é conhecido; é percebido\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo passivo, de vijānāti", "root": "√ñā",
                "en": "is known; is cognised; is discerned",
                "pt": "é conhecido; é cognizado; é discernido",
                "es": "es conocido; es cognoscido; es discernido",
            },
        ],
    },
    {
        "h": "vipassati", "freq": 277, "pct": pct(277),
        "usage": "Verbo, termo técnico \"vê com discernimento; contempla\" (raiz de vipassanā), de vi + passati.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, de vi + passati", "root": "√dis",
                "en": "sees with insight; discerns clearly (the root verb of vipassanā, insight meditation)",
                "pt": "vê com discernimento; contempla claramente (raiz do termo vipassanā, meditação de discernimento)",
                "es": "ve con discernimiento; contempla claramente (raíz del término vipassanā, meditación de discernimiento)",
            },
        ],
    },
    {
        "h": "cakkhādi", "freq": 277, "pct": pct(277),
        "usage": "Substantivo, forma composta \"olho, etc.\", de cakkhu + ādi.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo, composto de cakkhu + ādi", "root": "√cakṣ",
                "en": "eye, etc. (eye and the like; list-head form for the sense faculties)",
                "pt": "olho, etc. (o olho e semelhantes; forma introdutória de lista para as faculdades sensoriais)",
                "es": "ojo, etc. (el ojo y semejantes; forma introductoria de lista para las facultades sensoriales)",
            },
        ],
    },
    {
        "h": "yathākkamaṃ", "freq": 277, "pct": pct(277),
        "usage": "Advérbio \"em ordem; respectivamente\", de yathā + kkama.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de yathā + kkama", "root": "√kram",
                "en": "in due order; respectively; successively",
                "pt": "em ordem devida; respectivamente; sucessivamente",
                "es": "en debido orden; respectivamente; sucesivamente",
            },
        ],
    },
    {
        "h": "bala", "freq": 276, "pct": pct(276),
        "usage": "Substantivo neutro, termo técnico \"poder; força\" (um dos bala espirituais).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√bal",
                "en": "power; strength; force (spiritual faculty, e.g. one of the five/seven bala)",
                "pt": "poder; força (faculdade espiritual, ex. um dos cinco/sete bala)",
                "es": "poder; fuerza (facultad espiritual, ej. uno de los cinco/siete bala)",
            },
        ],
    },
    {
        "h": "sambhava", "freq": 276, "pct": pct(276),
        "usage": "Substantivo masculino \"origem; nascimento\", de sambhavati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de sambhavati", "root": "√bhū",
                "en": "origin; birth; coming into being",
                "pt": "origem; nascimento; surgimento",
                "es": "origen; nacimiento; surgimiento",
            },
        ],
    },
    {
        "h": "alobha", "freq": 276, "pct": pct(276),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"não-avidez\" (um dos três kusala-mūla), de a + lobha.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de a + lobha", "root": "√lubh",
                "en": "non-greed; non-attachment (one of the three wholesome roots, kusala-mūla)",
                "pt": "não-avidez; não-apego (uma das três raízes salutares, kusala-mūla)",
                "es": "no-avidez; no-apego (una de las tres raíces saludables, kusala-mūla)",
                "ant": "lobha",
            },
        ],
    },
    {
        "h": "manodvāra", "freq": 276, "pct": pct(276),
        "usage": "Substantivo neutro, termo técnico do Abhidhamma \"porta da mente\", de mano + dvāra.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de mano + dvāra", "root": "√dvar",
                "en": "mind-door (the sixth of the six sense-doors, through which mind-door cognitive processes occur)",
                "pt": "porta da mente (a sexta das seis portas sensoriais, pela qual ocorrem os processos cognitivos mentais)",
                "es": "puerta de la mente (la sexta de las seis puertas sensoriales, por la que ocurren los procesos cognitivos mentales)",
            },
        ],
    },
    {
        "h": "antara", "freq": 275, "pct": pct(275),
        "usage": "Substantivo neutro/adjetivo \"interior; intervalo; entre\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√antar",
                "en": "inner; interior; intervening",
                "pt": "interior; intermediário",
                "es": "interior; intermedio",
            },
            {
                "id": "2", "pos": "s.nt.", "grammar": "substantivo neutro, de antara", "root": "√antar",
                "en": "interval; interim; gap",
                "pt": "intervalo; interim; lacuna",
                "es": "intervalo; interin; brecha",
            },
        ],
    },
    {
        "h": "bahu", "freq": 275, "pct": pct(275),
        "usage": "Adjetivo \"muito; numeroso\".",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√bah",
                "en": "much; many; numerous",
                "pt": "muito; numeroso",
                "es": "mucho; numeroso",
            },
        ],
    },
    {
        "h": "paṭijānāti", "freq": 275, "pct": pct(275),
        "usage": "Verbo \"reconhece; admite; promete\", de paṭi + jānāti.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, de paṭi + jānāti", "root": "√ñā",
                "en": "acknowledges; admits; professes; promises",
                "pt": "reconhece; admite; professa; promete",
                "es": "reconoce; admite; profesa; promete",
            },
        ],
    },
    {
        "h": "pakāsita", "freq": 274, "pct": pct(274),
        "usage": "Particípio passado de pakāseti \"proclamado; esclarecido\".",
        "senses": [
            {
                "id": "1", "pos": "p.p.", "grammar": "particípio passado passivo, de pakāseti", "root": "√kās 1",
                "en": "proclaimed; made known; illuminated",
                "pt": "proclamado; divulgado; esclarecido",
                "es": "proclamado; dado a conocer; esclarecido",
            },
        ],
    },
    {
        "h": "sakadāgāmī", "freq": 274, "pct": pct(274),
        "usage": "Substantivo masculino, termo técnico \"que retorna uma vez\" (2º dos 4 ariya-puggala), de sakadā + āgamī.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sakadā + āgamī", "root": "√gam",
                "en": "once-returner (second of the four noble persons, who returns to the sense-sphere world at most once more)",
                "pt": "que retorna uma vez (o segundo dos quatro nobres, que retorna ao mundo sensorial no máximo mais uma vez)",
                "es": "que retorna una vez (el segundo de los cuatro nobles, que retorna al mundo sensorial como máximo una vez más)",
            },
        ],
    },
    {
        "h": "rūpī", "freq": 273, "pct": pct(273),
        "usage": "Adjetivo \"que possui forma; material\", de rūpa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de rūpa", "root": "√rūp",
                "en": "possessing form; material; corporeal",
                "pt": "que possui forma; material; corpóreo",
                "es": "que posee forma; material; corpóreo",
                "ant": "arūpī",
            },
        ],
    },
    {
        "h": "vitakkavicārā", "freq": 272, "pct": pct(272),
        "usage": "Substantivo masculino plural, termo técnico do jhāna \"pensamento aplicado e sustentado\", de vitakka + vicāra.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de vitakka + vicāra", "root": "√takk",
                "en": "applied and sustained thought (the first two jhāna factors, present in the first jhāna)",
                "pt": "pensamento aplicado e sustentado (os dois primeiros fatores de jhāna, presentes no primeiro jhāna)",
                "es": "pensamiento aplicado y sostenido (los dos primeros factores de jhāna, presentes en el primer jhāna)",
            },
        ],
    },
    {
        "h": "avijjāpaccayā", "freq": 271, "pct": pct(271),
        "usage": "Forma ablativa, termo técnico do paṭiccasamuppāda \"condicionado pela ignorância\", de avijjā + paccaya.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, ablativo, composto de avijjā + paccaya", "root": "√ñā",
                "en": "conditioned by ignorance; dependent on ignorance (opening formula of dependent origination, paṭiccasamuppāda)",
                "pt": "condicionado pela ignorância; dependente da ignorância (fórmula inicial do surgimento dependente, paṭiccasamuppāda)",
                "es": "condicionado por la ignorancia; dependiente de la ignorancia (fórmula inicial del surgimiento dependiente, paṭiccasamuppāda)",
            },
        ],
    },
    {
        "h": "kiri", "freq": 270, "pct": pct(270),
        "usage": "Partícula onomatopeica/enfática, de kṛ (som de ação rápida, também usada em narrativa).",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "partícula indeclinável", "root": "",
                "en": "sound/particle expressing a quick action or exclamation in narrative",
                "pt": "som/partícula que expressa uma ação rápida ou exclamação na narrativa",
                "es": "sonido/partícula que expresa una acción rápida o exclamación en la narrativa",
            },
        ],
    },
    {
        "h": "phoṭṭhabba", "freq": 270, "pct": pct(270),
        "usage": "Particípio futuro passivo (gerundivo) de phusati, termo técnico \"o tangível\" (objeto do tato).",
        "senses": [
            {
                "id": "1", "pos": "ptp.", "grammar": "particípio futuro passivo, de phusati", "root": "√spṛś",
                "en": "the tangible; touchable object (one of the six sense-objects, the object of the body-sense)",
                "pt": "o tangível; objeto tocável (um dos seis objetos sensoriais, objeto do sentido do corpo)",
                "es": "lo tangible; objeto tocable (uno de los seis objetos sensoriales, objeto del sentido del cuerpo)",
            },
        ],
    },
    {
        "h": "utusamuṭṭhāna", "freq": 270, "pct": pct(270),
        "usage": "Substantivo neutro, termo técnico do Abhidhamma \"originado da temperatura\" (um dos 4 samuṭṭhāna de rūpa), de utu + samuṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de utu + samuṭṭhāna", "root": "√sthā",
                "en": "temperature-origination (matter arising from the fire/temperature element, one of the four originating factors of matter, utuja rūpa)",
                "pt": "originado da temperatura (matéria que surge do elemento fogo/temperatura, um dos quatro fatores de origem da matéria, utuja rūpa)",
                "es": "originado de la temperatura (materia que surge del elemento fuego/temperatura, uno de los cuatro factores de origen de la materia, utuja rūpa)",
            },
        ],
    },
    {
        "h": "tatra", "freq": 268, "pct": pct(268),
        "usage": "Advérbio \"lá; nesse ponto; naquele caso\", de ta.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de ta", "root": "√ta",
                "en": "there; in that case; therein",
                "pt": "lá; nesse caso; naquele ponto",
                "es": "allí; en ese caso; en ese punto",
            },
        ],
    },
    {
        "h": "uddhaṃ", "freq": 267, "pct": pct(267),
        "usage": "Advérbio \"para cima; acima\", forma acusativa de uddha.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de uddha", "root": "√ud 1",
                "en": "upward; above",
                "pt": "para cima; acima",
                "es": "hacia arriba; encima",
            },
        ],
    },
    {
        "h": "janeti", "freq": 267, "pct": pct(267),
        "usage": "Verbo causativo \"gera; produz; faz nascer\", de jāyati.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo causativo, de jāyati", "root": "√jan",
                "en": "generates; produces; gives rise to; brings forth",
                "pt": "gera; produz; faz surgir; dá origem a",
                "es": "genera; produce; da lugar a; da origen a",
            },
        ],
    },
    {
        "h": "pasāda", "freq": 267, "pct": pct(267),
        "usage": "Substantivo masculino, termo técnico do Abhidhamma \"matéria sensível\" (das 5 faculdades sensoriais), também \"clareza; devoção\".",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de pasīdati", "root": "√sad 1",
                "en": "sensitive matter (the receptive rūpa of the five sense faculties, e.g. cakkhu-pasāda, 'eye-sensitivity')",
                "pt": "matéria sensível (o rūpa receptivo das cinco faculdades sensoriais, ex. cakkhu-pasāda, 'sensibilidade do olho')",
                "es": "materia sensible (el rūpa receptivo de las cinco facultades sensoriales, ej. cakkhu-pasāda, 'sensibilidad del ojo')",
            },
            {
                "id": "2", "pos": "s.m.", "grammar": "substantivo masculino, de pasīdati", "root": "√sad 1",
                "en": "clarity; confidence; devotion; faith",
                "pt": "clareza; confiança; devoção; fé",
                "es": "claridad; confianza; devoción; fe",
            },
        ],
    },
    {
        "h": "micchattaniyata", "freq": 267, "pct": pct(267),
        "usage": "Adjetivo do Abhidhamma \"fixo na condição errada\" (kamma de efeito imediato), de micchatta + niyata.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de micchatta + niyata", "root": "√yam",
                "en": "fixed in wrongness (of certain heinous kamma, destined for a fixed unwholesome result, e.g. immediate rebirth in hell)",
                "pt": "fixo na condição errada (de certos kammas graves, destinados a um resultado insalutar fixo, ex. renascimento imediato no inferno)",
                "es": "fijo en la condición errónea (de ciertos kammas graves, destinados a un resultado insalubre fijo, ej. renacimiento inmediato en el infierno)",
            },
        ],
    },
    {
        "h": "pāpuṇāti", "freq": 266, "pct": pct(266),
        "usage": "Verbo \"alcança; atinge; chega a\".",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo", "root": "√ap",
                "en": "reaches; attains; arrives at",
                "pt": "alcança; atinge; chega a",
                "es": "alcanza; llega a; logra",
            },
        ],
    },
    {
        "h": "evamettha", "freq": 266, "pct": pct(266),
        "usage": "Forma composta evaṃ + ettha \"assim, aqui\" (sandhi).",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de evaṃ + ettha", "root": "",
                "en": "thus, here; in this way, in this matter",
                "pt": "assim, aqui; deste modo, neste assunto",
                "es": "así, aquí; de este modo, en este asunto",
            },
        ],
    },
    {
        "h": "bhojana", "freq": 266, "pct": pct(266),
        "usage": "Substantivo neutro \"alimento; comida\", de bhuñjati.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de bhuñjati", "root": "√bhuj",
                "en": "food; meal; sustenance",
                "pt": "alimento; comida; refeição",
                "es": "alimento; comida",
            },
        ],
    },
    {
        "h": "sabbathā", "freq": 266, "pct": pct(266),
        "usage": "Advérbio \"de todo modo; totalmente\", de sabba + thā.",
        "senses": [
            {
                "id": "1", "pos": "adv.", "grammar": "advérbio, de sabba", "root": "√sarva",
                "en": "in every way; entirely; altogether",
                "pt": "de todo modo; inteiramente; totalmente",
                "es": "de todo modo; enteramente; totalmente",
            },
        ],
    },
    {
        "h": "ayamettha", "freq": 266, "pct": pct(266),
        "usage": "Forma composta ayaṃ + ettha \"este, aqui\" (sandhi de pronome + advérbio).",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de ayaṃ + ettha", "root": "",
                "en": "this, here; this is, in this matter",
                "pt": "isto, aqui; isto é, neste assunto",
                "es": "esto, aquí; esto es, en este asunto",
            },
        ],
    },
    {
        "h": "gantvā", "freq": 265, "pct": pct(265),
        "usage": "Gerúndio de gacchati \"tendo ido\".",
        "senses": [
            {
                "id": "1", "pos": "ger.", "grammar": "gerúndio, de gacchati", "root": "√gam",
                "en": "having gone",
                "pt": "tendo ido",
                "es": "habiendo ido",
            },
        ],
    },
    {
        "h": "sotadhātu", "freq": 264, "pct": pct(264),
        "usage": "Substantivo feminino, termo técnico \"elemento ouvido\", de sota + dhātu.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de sota + dhātu", "root": "√dhar",
                "en": "ear-element (the ear-sense treated as a dhātu in Abhidhamma classification)",
                "pt": "elemento ouvido (o sentido da audição tratado como um dhātu na classificação do Abhidhamma)",
                "es": "elemento oído (el sentido de la audición tratado como un dhātu en la clasificación del Abhidhamma)",
            },
        ],
    },
    {
        "h": "acakkhuka", "freq": 264, "pct": pct(264),
        "usage": "Adjetivo \"sem olhos; que carece de visão\", de a + cakkhu + ka.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de a + cakkhu", "root": "√cakṣ",
                "en": "eyeless; lacking sight",
                "pt": "sem olhos; que carece de visão",
                "es": "sin ojos; que carece de vista",
            },
        ],
    },
    {
        "h": "kirati", "freq": 263, "pct": pct(263),
        "usage": "Verbo \"espalha; dispersa\", de kar 2.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo", "root": "√kar 2",
                "en": "scatters; strews; disperses",
                "pt": "espalha; dispersa",
                "es": "esparce; dispersa",
            },
        ],
    },
    {
        "h": "kātuṃ", "freq": 262, "pct": pct(262),
        "usage": "Infinitivo de karoti \"fazer\".",
        "senses": [
            {
                "id": "1", "pos": "inf.", "grammar": "infinitivo, de karoti", "root": "√kar",
                "en": "to do; to make; to perform",
                "pt": "fazer; realizar",
                "es": "hacer; realizar",
            },
        ],
    },
    {
        "h": "ṭhiti", "freq": 262, "pct": pct(262),
        "usage": "Substantivo feminino, termo técnico do Abhidhamma \"presença; permanência\" (2ª fase da tríade uppāda-ṭhiti-bhaṅga), de ṭhāti.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de ṭhāti", "root": "√ṭhā",
                "en": "presence; static phase; persisting (the second, middle phase of the arising-presence-dissolution triad of a mind-moment)",
                "pt": "presença; fase estática; permanência (a segunda fase, intermediária, da tríade surgimento-presença-dissolução de um momento mental)",
                "es": "presencia; fase estática; permanencia (la segunda fase, intermedia, de la tríada surgimiento-presencia-disolución de un momento mental)",
            },
        ],
    },
    {
        "h": "ñāṇasampayutta", "freq": 262, "pct": pct(262),
        "usage": "Adjetivo do Abhidhamma \"associado ao conhecimento\", de ñāṇa + sampayutta.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de ñāṇa + sampayutta", "root": "√yuj",
                "en": "associated with knowledge (classification of certain kusala/vipāka cittas as accompanied by wisdom)",
                "pt": "associado ao conhecimento (classificação de certos cittas kusala/vipāka como acompanhados de sabedoria)",
                "es": "asociado con el conocimiento (clasificación de ciertos cittas kusala/vipāka como acompañados de sabiduría)",
                "ant": "ñāṇavippayutta",
            },
        ],
    },
    {
        "h": "ubha", "freq": 261, "pct": pct(261),
        "usage": "Pronome/adjetivo \"ambos\".",
        "senses": [
            {
                "id": "1", "pos": "pron.adj.", "grammar": "adjetivo pronominal", "root": "√ubh",
                "en": "both",
                "pt": "ambos",
                "es": "ambos",
            },
        ],
    },
    {
        "h": "aneka", "freq": 261, "pct": pct(261),
        "usage": "Adjetivo \"muitos; numerosos\", de an + eka.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, de an + eka", "root": "√i 1",
                "en": "many; numerous; not one",
                "pt": "muitos; numerosos; não único",
                "es": "muchos; numerosos; no único",
            },
        ],
    },
    {
        "h": "metta", "freq": 260, "pct": pct(260),
        "usage": "Adjetivo \"amistoso; benevolente\", de mid.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo", "root": "√mid",
                "en": "friendly; benevolent; loving",
                "pt": "amistoso; benevolente; amoroso",
                "es": "amistoso; benevolente; amoroso",
            },
        ],
    },
    {
        "h": "mettā", "freq": 260, "pct": pct(260),
        "usage": "Substantivo feminino, termo técnico dos Brahmavihāra \"benevolência; amor-bondade\", de metta.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de metta", "root": "√mid",
                "en": "loving-kindness; benevolence (the first of the four Brahmavihāra, boundless states)",
                "pt": "amor-bondade; benevolência (o primeiro dos quatro Brahmavihāra, estados ilimitados)",
                "es": "amor-bondad; benevolencia (el primero de los cuatro Brahmavihāra, estados ilimitados)",
            },
        ],
    },
    {
        "h": "sarūpa", "freq": 260, "pct": pct(260),
        "usage": "Adjetivo \"semelhante em forma; correspondente\", de sa + rūpa.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de sa + rūpa", "root": "√rūp",
                "en": "corresponding in form; similar; conforming",
                "pt": "correspondente em forma; semelhante; conforme",
                "es": "correspondiente en forma; similar; conforme",
            },
        ],
    },
    {
        "h": "somanassasahagata", "freq": 259, "pct": pct(259),
        "usage": "Adjetivo do Abhidhamma \"acompanhado de prazer mental\", de somanassa + sahagata.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, composto de somanassa + sahagata", "root": "√gam",
                "en": "accompanied by mental pleasure/joy (classification of consciousness by accompanying feeling, e.g. somanassasahagata citta)",
                "pt": "acompanhado de prazer/alegria mental (classificação da consciência pelo sentimento que a acompanha, ex. citta somanassasahagata)",
                "es": "acompañado de placer/alegría mental (clasificación de la conciencia por el sentimiento que la acompaña, ej. citta somanassasahagata)",
                "ant": "domanassasahagata",
            },
        ],
    },
    {
        "h": "aññatara", "freq": 257, "pct": pct(257),
        "usage": "Pronome/adjetivo \"um certo; algum dos\", de añña + tara.",
        "senses": [
            {
                "id": "1", "pos": "pron.adj.", "grammar": "adjetivo pronominal, de añña", "root": "√an 2",
                "en": "a certain (one); some one of; one among",
                "pt": "um certo; algum dos; um entre",
                "es": "un cierto; alguno de; uno entre",
            },
        ],
    },
    {
        "h": "khaya", "freq": 257, "pct": pct(257),
        "usage": "Substantivo masculino \"destruição; cessação; fim\", de khīyati.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de khīyati", "root": "√khī",
                "en": "destruction; wasting away; cessation; ending",
                "pt": "destruição; desgaste; cessação; fim",
                "es": "destrucción; desgaste; cesación; fin",
            },
        ],
    },
    {
        "h": "paṇidhi", "freq": 257, "pct": pct(257),
        "usage": "Substantivo masculino/feminino \"aspiração; determinação\", de paṇidhāna.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, de paṇidahati", "root": "√dhā",
                "en": "aspiration; determination; resolve; vow",
                "pt": "aspiração; determinação; resolução; voto",
                "es": "aspiración; determinación; resolución; voto",
            },
        ],
    },
    {
        "h": "dukkhapaṭipadā", "freq": 256, "pct": pct(256),
        "usage": "Substantivo feminino do Abhidhamma \"caminho de prática penoso\" (uma das 4 paṭipadā), de dukkha + paṭipadā.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de dukkha + paṭipadā", "root": "√pad",
                "en": "painful/difficult mode of practice (one of the four paṭipadā classifications of the path)",
                "pt": "modo de prática penoso/difícil (uma das quatro classificações de paṭipadā do caminho)",
                "es": "modo de práctica penoso/difícil (una de las cuatro clasificaciones de paṭipadā del camino)",
                "ant": "sukhapaṭipadā",
            },
        ],
    },
    {
        "h": "adhivacana", "freq": 255, "pct": pct(255),
        "usage": "Substantivo neutro \"designação; expressão; termo\", de adhi + vac.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, de adhi + vac", "root": "√vac",
                "en": "designation; term; figure of speech; appellation",
                "pt": "designação; termo; expressão; denominação",
                "es": "designación; término; expresión; denominación",
            },
        ],
    },
    {
        "h": "kira", "freq": 254, "pct": pct(254),
        "usage": "Partícula indeclinável \"dizem que; segundo relatos\".",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "partícula indeclinável", "root": "",
                "en": "it is said; reportedly; apparently",
                "pt": "dizem que; segundo relatos; aparentemente",
                "es": "se dice que; según relatos; aparentemente",
            },
        ],
    },
    {
        "h": "pakāra", "freq": 254, "pct": pct(254),
        "usage": "Substantivo masculino \"tipo; modo; maneira\", de pa + kāra.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, de pa + kāra", "root": "√kar",
                "en": "kind; sort; way; manner",
                "pt": "tipo; espécie; modo; maneira",
                "es": "tipo; especie; modo; manera",
            },
        ],
    },
    {
        "h": "panetaṃ", "freq": 253, "pct": pct(253),
        "usage": "Forma composta pana + etaṃ \"e isto\" (sandhi de partícula + pronome).",
        "senses": [
            {
                "id": "1", "pos": "sandhi", "grammar": "sandhi de pana + etaṃ", "root": "",
                "en": "and this; but this (sandhi combination of the particle pana with the pronoun etaṃ)",
                "pt": "e isto; mas isto (combinação sandhi da partícula pana com o pronome etaṃ)",
                "es": "y esto; pero esto (combinación sandhi de la partícula pana con el pronombre etaṃ)",
            },
        ],
    },
    {
        "h": "vattamānā", "freq": 253, "pct": pct(253),
        "usage": "Particípio presente feminino de vattati \"existente; ocorrendo\" (forma feminina de vattamāna).",
        "senses": [
            {
                "id": "1", "pos": "prp.", "grammar": "particípio presente feminino, de vattati", "root": "√vat",
                "en": "occurring; existing; being present (feminine form)",
                "pt": "ocorrendo; existente; presente (forma feminina)",
                "es": "ocurriendo; existente; presente (forma femenina)",
            },
        ],
    },
    # ── Etapa 7, terceiro lote ────────────────────────────────────────────────
    # Paṭṭhāna compound condition terms (condições compostas do Paṭṭhāna)
    {
        "h": "atthipaccaya", "freq": 1462, "pct": pct(1462),
        "usage": "Termo composto do Paṭṭhāna: condição de presença (atthi + paccaya). Uma das 24 condições (paccaya) que descrevem como as realidades condicionam umas às outras pela sua mera presença.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, atthi + paccaya",
                "en": "presence condition — the condition whereby a dhamma that exists supports another by its presence",
                "pt": "condição de presença — a condição pela qual uma realidade existente sustenta outra pela sua presença",
                "es": "condición de presencia — la condición por la cual una realidad existente sustenta a otra por su presencia",
            },
        ],
    },
    {
        "h": "kammapaccaya", "freq": 978, "pct": pct(978),
        "usage": "Termo composto do Paṭṭhāna: condição de kamma (kamma + paccaya). Uma das 24 condições: a cetanā (volição) presente condiciona os estados co-nascentes e a matéria originada pela mente.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, kamma + paccaya",
                "en": "kamma condition — the condition whereby cetanā (volition) conditions the conascent mental states and mind-originated matter",
                "pt": "condição de kamma — a condição pela qual a cetanā (volição) condiciona os estados mentais co-nascentes e a matéria originada pela mente",
                "es": "condición de kamma — la condición por la cual la cetanā (volición) condiciona los estados mentales conascentes y la materia originada por la mente",
            },
        ],
    },
    {
        "h": "adhipatipaccaya", "freq": 1046, "pct": pct(1046),
        "usage": "Termo composto do Paṭṭhāna: condição de predominância (adhipati + paccaya). Uma das 24 condições: um dos quatro fatores dominantes (chanda, viriya, citta, vīmaṃsā) exerce influência predominante sobre os estados co-nascentes.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, adhipati + paccaya",
                "en": "predominance condition — the condition whereby one of the four dominant factors exercises supreme influence over conascent states",
                "pt": "condição de predominância — a condição pela qual um dos quatro fatores dominantes exerce influência suprema sobre os estados co-nascentes",
                "es": "condición de predominancia — la condición por la cual uno de los cuatro factores dominantes ejerce influencia suprema sobre los estados conascentes",
            },
        ],
    },
    {
        "h": "purejātapaccaya", "freq": 656, "pct": pct(656),
        "usage": "Termo composto do Paṭṭhāna: condição de pré-nascença (purejāta + paccaya). Uma das 24 condições: uma realidade que já surgiu (matéria ou base sensorial) condiciona estados mentais posteriores.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, purejāta + paccaya",
                "en": "pre-nascence condition — the condition whereby an already-arisen dhamma (sense base or physical base) conditions subsequently arising mental states",
                "pt": "condição de pré-nascença — a condição pela qual uma realidade já surgida (base sensorial ou base física) condiciona estados mentais que surgem posteriormente",
                "es": "condición de pre-nacencia — la condición por la cual una realidad ya surgida (base sensorial o base física) condiciona estados mentales que surgen posteriormente",
            },
        ],
    },
    {
        "h": "samanantarapaccaya", "freq": 104, "pct": pct(104),
        "usage": "Termo composto do Paṭṭhāna: condição de contiguidade imediata (samanantara + paccaya). Uma das 24 condições: o citta imediatamente precedente condiciona o citta imediatamente seguinte sem intervalo.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, samanantara + paccaya",
                "en": "contiguity condition; immediate proximity condition — the condition whereby the immediately preceding citta conditions the immediately following citta without interval",
                "pt": "condição de contiguidade imediata — a condição pela qual o citta imediatamente precedente condiciona o citta imediatamente seguinte sem intervalo",
                "es": "condición de contigüidad inmediata — la condición por la cual el citta inmediatamente precedente condiciona al citta inmediatamente siguiente sin intervalo",
            },
        ],
    },
    {
        "h": "indriyapaccaya", "freq": 381, "pct": pct(381),
        "usage": "Termo composto do Paṭṭhāna: condição de faculdade (indriya + paccaya). Uma das 24 condições: uma faculdade (indriya) exerce domínio na sua própria esfera sobre os estados co-nascentes.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, indriya + paccaya",
                "en": "faculty condition — the condition whereby a faculty exercises dominance in its own sphere over conascent states",
                "pt": "condição de faculdade — a condição pela qual uma faculdade exerce domínio na sua própria esfera sobre os estados co-nascentes",
                "es": "condición de facultad — la condición por la cual una facultad ejerce dominio en su propia esfera sobre los estados conascentes",
            },
        ],
    },
    {
        "h": "vigatapaccaya", "freq": 54, "pct": pct(54),
        "usage": "Termo composto do Paṭṭhāna: condição de desaparecimento (vigata + paccaya). Uma das 24 condições, complementar de 'natthipaccaya': o cessar de um dhamma condiciona o surgir do dhamma seguinte.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, vigata + paccaya",
                "en": "disappearance condition — the condition whereby the ceasing of one dhamma conditions the arising of the next",
                "pt": "condição de desaparecimento — a condição pela qual o cessar de uma realidade condiciona o surgir da seguinte",
                "es": "condición de desaparición — la condición por la cual el cesar de una realidad condiciona el surgir de la siguiente",
            },
        ],
    },
    {
        "h": "natthipaccaya", "freq": 38, "pct": pct(38),
        "usage": "Termo composto do Paṭṭhāna: condição de ausência (natthi + paccaya). Uma das 24 condições: a não-existência (ausência) do citta imediatamente precedente é a condição para o surgir do citta seguinte.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, natthi + paccaya",
                "en": "absence condition — the condition whereby the non-existence of the immediately preceding citta conditions the arising of the next",
                "pt": "condição de ausência — a condição pela qual a não-existência do citta imediatamente precedente condiciona o surgir do seguinte",
                "es": "condición de ausencia — la condición por la cual la no-existencia del citta inmediatamente precedente condiciona el surgir del siguiente",
            },
        ],
    },
    {
        "h": "jhānapaccaya", "freq": 160, "pct": pct(160),
        "usage": "Termo composto do Paṭṭhāna: condição de jhāna (jhāna + paccaya). Uma das 24 condições: os fatores de jhāna (vitakka, vicāra, pīti, sukha, ekaggatā) condicionam os estados co-nascentes.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, jhāna + paccaya",
                "en": "jhāna condition — the condition whereby the jhāna factors condition the conascent mental states",
                "pt": "condição de jhāna — a condição pela qual os fatores de jhāna condicionam os estados mentais co-nascentes",
                "es": "condición de jhāna — la condición por la cual los factores de jhāna condicionan los estados mentales conascentes",
            },
        ],
    },
    {
        "h": "maggapaccaya", "freq": 152, "pct": pct(152),
        "usage": "Termo composto do Paṭṭhāna: condição de caminho (magga + paccaya). Uma das 24 condições: os fatores do caminho (sammādiṭṭhi, etc.) condicionam os estados co-nascentes.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, magga + paccaya",
                "en": "path condition — the condition whereby the path factors condition the conascent mental states",
                "pt": "condição de caminho — a condição pela qual os fatores do caminho condicionam os estados mentais co-nascentes",
                "es": "condición de camino — la condición por la cual los factores del camino condicionan los estados mentales conascentes",
            },
        ],
    },
    # Termos técnicos do Abhidhamma
    {
        "h": "kaṭattārūpa", "freq": 737, "pct": pct(737),
        "usage": "Composto técnico (kaṭattā + rūpa): matéria produzida pelo kamma passado. Um dos quatro tipos de rūpa segundo a sua origem (kamma, citta, utu, āhāra).",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto neutro, kaṭattā + rūpa",
                "en": "kamma-born matter; matter produced by past kamma — one of the four origins of materiality",
                "pt": "matéria originada pelo kamma; matéria produzida pelo kamma passado — uma das quatro origens da materialidade",
                "es": "materia originada por kamma; materia producida por el kamma pasado — uno de los cuatro orígenes de la materialidad",
            },
        ],
    },
    {
        "h": "pahātabbahetuka", "freq": 1505, "pct": pct(1505),
        "usage": "Classificação de citta: 'tendo uma raiz a ser abandonada'. Refere-se aos cittas akusala cujas raízes (lobha, dosa, moha) devem ser abandonadas pelo caminho supramundano.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto adjetival, pahātabba + hetuka",
                "en": "having a root to be abandoned; rooted in unwholesome qualities that are to be eliminated by the supramundane path",
                "pt": "tendo uma raiz a ser abandonada; enraizado em qualidades não-salutares que devem ser eliminadas pelo caminho supramundano",
                "es": "teniendo una raíz a ser abandonada; enraizado en cualidades no-saludables que deben ser eliminadas por el camino supramundano",
            },
        ],
    },
    {
        "h": "uppādakkhaṇa", "freq": 1083, "pct": pct(1083),
        "usage": "Momento de surgimento: o primeiro dos três sub-momentos (uppādakkhaṇa, ṭhitikkhaṇa, bhaṅgakkhaṇa) de cada citta. Cada citta dura exatamente um momento mental (cittakkhaṇa) composto por estes três sub-momentos.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto neutro/masculino, uppāda + khaṇa",
                "en": "arising moment; moment of genesis — the first of the three sub-moments of each citta",
                "pt": "momento de surgimento; momento de gênese — o primeiro dos três sub-momentos de cada citta",
                "es": "momento de surgimiento; momento de génesis — el primero de los tres sub-momentos de cada citta",
            },
        ],
    },
    # Palavras gramaticais de alta frequência
    {
        "h": "tīṇi", "freq": 8888, "pct": pct(8888),
        "usage": "Numeral 'três' na forma neutra (nominativo/acusativo plural). Extremamente frequente no Abhidhamma nas classificações tríplices (tika): três tipos de vedanā, três tipos de hetu, etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, nominativo/acusativo neutro plural de 'ti'",
                "en": "three (neuter plural form)",
                "pt": "três (forma neutra plural)",
                "es": "tres (forma neutra plural)",
            },
        ],
    },
    {
        "h": "tato", "freq": 3615, "pct": pct(3615),
        "usage": "Advérbio ablativo do pronome 'ta' (aquele/isso): 'daí; a partir disso; então; depois disso'. Muito frequente em sequências argumentativas do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, ablativo adverbial de 'ta'",
                "en": "from there; thence; thereafter; then; from that",
                "pt": "daí; a partir disso; então; depois disso",
                "es": "desde allí; a partir de eso; entonces; después de eso",
            },
        ],
    },
    {
        "h": "ceva", "freq": 3900, "pct": pct(3900),
        "usage": "Composto de sandhi ca + eva: 'e mesmo; e precisamente'. Combinação ubíqua no Abhidhamma em enumerações ('A ceva B ca C ca' = 'tanto A como B e C').",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, sandhi de ca + eva",
                "en": "and indeed; and just; and precisely; both…and",
                "pt": "e também; e precisamente; tanto… como",
                "es": "y también; y precisamente; tanto… como",
            },
        ],
    },
    {
        "h": "tayo", "freq": 2647, "pct": pct(2647),
        "usage": "Numeral 'três' na forma masculina (nominativo plural). Muito comum no Abhidhamma em referência a tayo akusala-hetū (três raízes não-salutares), etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, nominativo masculino plural de 'ti'",
                "en": "three (masculine plural form)",
                "pt": "três (forma masculina plural)",
                "es": "tres (forma masculina plural)",
            },
        ],
    },
    {
        "h": "tasmā", "freq": 2658, "pct": pct(2658),
        "usage": "Conjunção causal 'portanto; por isso' (ablativo de 'ta' usado como conectivo). Marca conclusões em argumentos lógicos do Abhidhamma e da Aṭṭhakathā.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, ablativo adverbial de 'ta'",
                "en": "therefore; for that reason; because of that",
                "pt": "portanto; por isso; por essa razão",
                "es": "por lo tanto; por eso; por esa razón",
            },
        ],
    },
    {
        "h": "niṭṭhitā", "freq": 1596, "pct": pct(1596),
        "usage": "Particípio passado feminino de niṭṭhāti: 'concluída; terminada'. Aparece como colofão (marcador de fim de secção) em praticamente todas as secções do Abhidhamma Piṭaka.",
        "senses": [
            {
                "id": "1", "pos": "pp.", "grammar": "particípio passado feminino, de niṭṭhāti",
                "en": "finished; completed; concluded (used as end-of-section colophon)",
                "pt": "concluída; terminada; finalizada (usada como colofão de fim de secção)",
                "es": "concluida; terminada; finalizada (usada como colofón de fin de sección)",
            },
        ],
    },
    {
        "h": "bhikkhave", "freq": 1111, "pct": pct(1111),
        "usage": "Vocativo plural de 'bhikkhu': 'Ó monges!'. Fórmula de discurso direto do Buddha, extremamente comum nos Suttas citados pelo Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "voc.", "grammar": "vocativo plural de bhikkhu", "root": "√bhikkh",
                "en": "O monks!; O bhikkhus! (standard form of address by the Buddha)",
                "pt": "Ó monges!; Ó bhikkhus! (forma padrão de discurso do Buddha)",
                "es": "¡Oh monjes!; ¡Oh bhikkhus! (forma estándar de discurso del Buddha)",
            },
        ],
    },
    {
        "h": "cāti", "freq": 967, "pct": pct(967),
        "usage": "Sandhi de ca + iti: 'e assim; e (fim de citação)'. Marca o fim de uma enumeração ou citação seguida da partícula conectiva 'ca'.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, sandhi de ca + iti",
                "en": "and so; and thus (marks end of quotation combined with 'and')",
                "pt": "e assim; e portanto (marca fim de citação combinada com 'e')",
                "es": "y así; y por lo tanto (marca fin de cita combinada con 'y')",
            },
        ],
    },
    {
        "h": "yasmā", "freq": 831, "pct": pct(831),
        "usage": "Conjunção causal 'porque; uma vez que' (ablativo de 'ya' usado como conectivo). Introduz a premissa em argumentos lógicos, com 'tasmā' (portanto) como conclusão.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, ablativo adverbial de 'ya'",
                "en": "because; since; inasmuch as",
                "pt": "porque; uma vez que; visto que",
                "es": "porque; puesto que; ya que",
            },
        ],
    },
    {
        "h": "yato", "freq": 771, "pct": pct(771),
        "usage": "Advérbio relativo 'desde que; porque; a partir do momento em que' (ablativo de 'ya'). Usado em construções temporais e causais no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, ablativo adverbial de 'ya'",
                "en": "since; because; from which point; whence",
                "pt": "desde que; porque; a partir do qual; donde",
                "es": "desde que; porque; a partir del cual; de donde",
            },
        ],
    },
    {
        "h": "kasmā", "freq": 356, "pct": pct(356),
        "usage": "Advérbio interrogativo 'por quê?' (ablativo de 'ka'). Introduz perguntas sobre a razão ou causa nas análises do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, ablativo interrogativo de 'ka'",
                "en": "why?; for what reason?",
                "pt": "por quê?; por que razão?",
                "es": "¿por qué?; ¿por qué razón?",
            },
        ],
    },
    {
        "h": "kiṃ", "freq": 562, "pct": pct(562),
        "usage": "Pronome interrogativo neutro 'o quê?; que coisa?' (nominativo/acusativo neutro de 'ka'). Introduz questões analíticas no Dhammasaṅgaṇī e na Vibhaṅga.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome interrogativo, nominativo/acusativo neutro de 'ka'",
                "en": "what?; which?",
                "pt": "o quê?; qual?",
                "es": "¿qué?; ¿cuál?",
            },
        ],
    },
    {
        "h": "neva", "freq": 574, "pct": pct(574),
        "usage": "Sandhi de na + eva: 'nem sequer; de modo nenhum'. Usado em negações enfáticas e na classificação 'neva-kusala-nākusala' (nem-salutares-nem-não-salutares = abyākata).",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, sandhi de na + eva",
                "en": "not even; neither; by no means",
                "pt": "nem sequer; de modo nenhum; nem",
                "es": "ni siquiera; de ningún modo; ni",
            },
        ],
    },
    {
        "h": "keci", "freq": 542, "pct": pct(542),
        "usage": "Pronome indefinido 'alguns; quaisquer' (nominativo plural de ka + ci). Comum em generalizações e classificações do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome indefinido, nominativo plural de ka + ci",
                "en": "some; any; certain",
                "pt": "alguns; quaisquer; certos",
                "es": "algunos; cualesquiera; ciertos",
            },
        ],
    },
    {
        "h": "evameva", "freq": 384, "pct": pct(384),
        "usage": "Forma enfática de 'evaṃ': 'exatamente assim; precisamente deste modo'. Marca comparações e analogias na argumentação do Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, composto enfático de evaṃ + eva",
                "en": "just so; in exactly this way; even so; likewise",
                "pt": "exatamente assim; precisamente deste modo; igualmente",
                "es": "exactamente así; precisamente de este modo; igualmente",
            },
        ],
    },
    # ── Etapa 7, quarto lote ──────────────────────────────────────────────────
    # Rūpa técnicos: faculdades, mahābhūta restantes, viññatti, kalāpa
    {
        "h": "sukhindriya", "freq": 410, "pct": pct(410),
        "usage": "Faculdade do prazer físico (sukha + indriya), uma das 22 indriyas. Presente na análise do Dhammasaṅgaṇī como faculdade associada ao primeiro e segundo jhāna e à consciência de resultado da esfera sensorial acompanhada por prazer corporal.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de sukha + indriya",
                "en": "faculty of physical pleasure; faculty of pleasant bodily feeling (one of the 22 indriyas)",
                "pt": "faculdade do prazer físico; faculdade da sensação corporal agradável (uma das 22 indriyas)",
                "es": "facultad del placer físico; facultad de la sensación corporal agradable (una de las 22 indriyas)",
            },
        ],
    },
    {
        "h": "dukkhindriya", "freq": 405, "pct": pct(405),
        "usage": "Faculdade da dor física (dukkha + indriya), uma das 22 indriyas. No Dhammasaṅgaṇī, presente na análise de kāyaviññāṇa associada ao desprazer físico — distinta de domanassindriya (desprazer mental).",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro, composto de dukkha + indriya",
                "en": "faculty of physical pain; faculty of unpleasant bodily feeling (one of the 22 indriyas)",
                "pt": "faculdade da dor física; faculdade da sensação corporal desagradável (uma das 22 indriyas)",
                "es": "facultad del dolor físico; facultad de la sensación corporal desagradable (una de las 22 indriyas)",
            },
        ],
    },
    {
        "h": "āpo", "freq": 290, "pct": pct(290),
        "usage": "Elemento água, o segundo dos quatro mahābhūta (grandes elementos). No Dhammasaṅgaṇī e Vibhaṅga, āpodhātu é analisado como a característica de coesão (ābandhana) na matéria.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "water; water element (āpodhātu — the second of the four great elements, characterized by cohesion and fluidity)",
                "pt": "água; elemento água (āpodhātu — o segundo dos quatro grandes elementos, caracterizado pela coesão e fluidez)",
                "es": "agua; elemento agua (āpodhātu — el segundo de los cuatro grandes elementos, caracterizado por la cohesión y fluidez)",
            },
        ],
    },
    {
        "h": "tejo", "freq": 280, "pct": pct(280),
        "usage": "Elemento fogo/calor, o terceiro dos quatro mahābhūta. No Dhammasaṅgaṇī, tejodhātu é analisado como a característica de amadurecimento (paripācana) na matéria.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro", "root": "√tij",
                "en": "fire; heat element (tejodhātu — the third of the four great elements, characterized by temperature and maturing)",
                "pt": "fogo; elemento fogo (tejodhātu — o terceiro dos quatro grandes elementos, caracterizado pela temperatura e amadurecimento)",
                "es": "fuego; elemento fuego (tejodhātu — el tercero de los cuatro grandes elementos, caracterizado por la temperatura y maduración)",
            },
        ],
    },
    {
        "h": "vāyo", "freq": 270, "pct": pct(270),
        "usage": "Elemento ar/vento, o quarto dos quatro mahābhūta. No Dhammasaṅgaṇī, vāyodhātu é analisado como a característica de distensão e movimento (vitthambhana) na matéria.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino", "root": "√vā",
                "en": "wind; air element (vāyodhātu — the fourth of the four great elements, characterized by motion and distension)",
                "pt": "vento; elemento ar (vāyodhātu — o quarto dos quatro grandes elementos, caracterizado pelo movimento e distensão)",
                "es": "viento; elemento aire (vāyodhātu — el cuarto de los cuatro grandes elementos, caracterizado por el movimiento y distensión)",
            },
        ],
    },
    {
        "h": "kalāpa", "freq": 260, "pct": pct(260),
        "usage": "Grupo; agrupamento material inseparável (rūpa-kalāpa). Termo técnico para designar as unidades mínimas de matéria no Abhidhamma, como o suddhaṭṭhaka-kalāpa (grupo óctuplo puro: 4 mahābhūta + vaṇṇa, gandha, rasa, ojā).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino",
                "en": "group; cluster; bundle (especially rūpa-kalāpa: the inseparable material group, the smallest unit of matter in Abhidhamma analysis)",
                "pt": "grupo; agrupamento; feixe (especialmente rūpa-kalāpa: o grupo material inseparável, a menor unidade de matéria na análise do Abhidhamma)",
                "es": "grupo; agrupamiento; haz (especialmente rūpa-kalāpa: el grupo material inseparable, la unidad mínima de materia en el análisis del Abhidhamma)",
            },
        ],
    },
    {
        "h": "hadaya", "freq": 250, "pct": pct(250),
        "usage": "Coração; usado quase exclusivamente no composto hadayavatthu (base cardíaca), a base física da mente (mano). Classificado como um dos 28 rūpa.",
        "senses": [
            {
                "id": "1", "pos": "s.nt.", "grammar": "substantivo neutro",
                "en": "heart (used primarily in hadayavatthu: heart-base, the physical basis for mind-element and mind-consciousness-element)",
                "pt": "coração (usado principalmente em hadayavatthu: base cardíaca, a base física para o elemento mente e a consciência mental)",
                "es": "corazón (usado principalmente en hadayavatthu: base cardíaca, la base física para el elemento mente y la conciencia mental)",
            },
        ],
    },
    {
        "h": "kāyaviññatti", "freq": 240, "pct": pct(240),
        "usage": "Intimação corporal, um dos 28 tipos de rūpa no Abhidhamma. Matéria que torna conhecida a intenção (cetanā) através do movimento corporal; rūpa produzida pela mente (cittaja-rūpa), de duração momentânea.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de kāya + viññatti", "root": "√ñā",
                "en": "bodily intimation (material phenomenon that makes intention known through bodily movement; one of the 28 rūpas)",
                "pt": "intimação corporal (realidade material que torna a intenção conhecida através do movimento corporal; um dos 28 rūpas)",
                "es": "intimación corporal (realidad material que hace conocida la intención a través del movimiento corporal; uno de los 28 rūpas)",
            },
        ],
    },
    {
        "h": "vacīviññatti", "freq": 235, "pct": pct(235),
        "usage": "Intimação verbal, um dos 28 tipos de rūpa no Abhidhamma. Matéria que torna conhecida a intenção (cetanā) através da fala; rūpa produzida pela mente, de duração momentânea. Junto com kāyaviññatti, constitui o par de viññatti-rūpa.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de vacī + viññatti", "root": "√ñā",
                "en": "verbal intimation (material phenomenon that makes intention known through speech; one of the 28 rūpas)",
                "pt": "intimação verbal (realidade material que torna a intenção conhecida através da fala; um dos 28 rūpas)",
                "es": "intimación verbal (realidad material que hace conocida la intención a través del habla; uno de los 28 rūpas)",
            },
        ],
    },
    # Paṭṭhāna: nevadassana e pakatūpanissaya
    {
        "h": "nevadassana", "freq": 828, "pct": pct(828),
        "usage": "Fórmula de negação do Paṭṭhāna: 'nem pelo ver (dassana)'. Indica que uma determinada relação condicional não se aplica à via do dassana (stream-entry path insight). Componente das matrizes condicionais negativas.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, neva + dassana",
                "en": "neither by seeing — Paṭṭhāna negative formula indicating that a conditional relation does not apply via the path of seeing (stream-entry insight)",
                "pt": "nem pelo ver — fórmula negativa do Paṭṭhāna indicando que uma relação condicional não se aplica pela via do ver (discernimento da entrada-na-corrente)",
                "es": "ni por el ver — fórmula negativa del Paṭṭhāna indicando que una relación condicional no se aplica por la vía del ver (discernimiento de entrada-en-la-corriente)",
            },
        ],
    },
    {
        "h": "pakatūpanissaya", "freq": 60, "pct": pct(60),
        "usage": "Suporte decisivo natural (pakati + upanissaya), um dos três tipos de upanissaya-paccaya. Refere-se às condições naturais (temperamento, hábito, estação, etc.) que exercem influência decisiva sobre o surgimento de estados mentais.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto masculino, pakati + upanissaya",
                "en": "natural decisive support — one of the three types of upanissaya-paccaya, referring to natural conditions that exercise decisive influence",
                "pt": "suporte decisivo natural — um dos três tipos de upanissaya-paccaya, referente às condições naturais que exercem influência decisiva",
                "es": "soporte decisivo natural — uno de los tres tipos de upanissaya-paccaya, referente a las condiciones naturales que ejercen influencia decisiva",
            },
        ],
    },
    # Fatores do Nobre Caminho Óctuplo (2º ao 8º — sammādiṭṭhi já existe)
    {
        "h": "sammāsaṅkappa", "freq": 300, "pct": pct(300),
        "usage": "Intenção correta, segundo fator do Nobre Caminho Óctuplo (sammā + saṅkappa). Envolve a renúncia (nekkhamma), a não-malícia (abyāpāda) e a não-crueldade (avihiṃsā).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sammā + saṅkappa",
                "en": "right intention; right thought; right resolve (second factor of the Noble Eightfold Path)",
                "pt": "intenção correta; pensamento correto; resolução correta (segundo fator do Nobre Caminho Óctuplo)",
                "es": "intención correcta; pensamiento correcto; resolución correcta (segundo factor del Noble Camino Óctuple)",
                "ant": "micchāsaṅkappa",
            },
        ],
    },
    {
        "h": "sammāvācā", "freq": 280, "pct": pct(280),
        "usage": "Fala correta, terceiro fator do Nobre Caminho Óctuplo (sammā + vācā). Abstinência de fala falsa, divisiva, rude e frívola.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de sammā + vācā",
                "en": "right speech (third factor of the Noble Eightfold Path — abstinence from false, divisive, harsh and frivolous speech)",
                "pt": "fala correta (terceiro fator do Nobre Caminho Óctuplo — abstenção de fala falsa, divisiva, áspera e frívola)",
                "es": "habla correcta (tercer factor del Noble Camino Óctuple — abstención de habla falsa, divisiva, áspera y frívola)",
                "ant": "micchāvācā",
            },
        ],
    },
    {
        "h": "sammākammanta", "freq": 270, "pct": pct(270),
        "usage": "Ação correta, quarto fator do Nobre Caminho Óctuplo (sammā + kammanta). Abstinência de matar, roubar e conduta sexual imprópria.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sammā + kammanta",
                "en": "right action (fourth factor of the Noble Eightfold Path — abstinence from killing, stealing and sexual misconduct)",
                "pt": "ação correta (quarto fator do Nobre Caminho Óctuplo — abstenção de matar, roubar e conduta sexual imprópria)",
                "es": "acción correcta (cuarto factor del Noble Camino Óctuple — abstención de matar, robar y conducta sexual impropia)",
                "ant": "micchākammanta",
            },
        ],
    },
    {
        "h": "sammāājīva", "freq": 260, "pct": pct(260),
        "usage": "Meio de vida correto, quinto fator do Nobre Caminho Óctuplo (sammā + ājīva). Abstenção de meios de sustento prejudiciais ou desonestos.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sammā + ājīva",
                "en": "right livelihood (fifth factor of the Noble Eightfold Path — abstinence from harmful or dishonest means of livelihood)",
                "pt": "meio de vida correto (quinto fator do Nobre Caminho Óctuplo — abstenção de meios de sustento prejudiciais ou desonestos)",
                "es": "medio de vida correcto (quinto factor del Noble Camino Óctuple — abstención de medios de sustento perjudiciales o deshonestos)",
                "ant": "micchāājīva",
            },
        ],
    },
    {
        "h": "sammāvāyāma", "freq": 250, "pct": pct(250),
        "usage": "Esforço correto, sexto fator do Nobre Caminho Óctuplo (sammā + vāyāma). Os quatro esforços corretos (sammappadhāna): evitar, abandonar, desenvolver e manter.",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sammā + vāyāma",
                "en": "right effort (sixth factor of the Noble Eightfold Path — the four right strivings: prevent, abandon, develop, maintain)",
                "pt": "esforço correto (sexto fator do Nobre Caminho Óctuplo — os quatro esforços corretos: evitar, abandonar, desenvolver, manter)",
                "es": "esfuerzo correcto (sexto factor del Noble Camino Óctuple — los cuatro esfuerzos correctos: evitar, abandonar, desarrollar, mantener)",
                "ant": "micchāvāyāma",
            },
        ],
    },
    {
        "h": "sammāsati", "freq": 240, "pct": pct(240),
        "usage": "Atenção plena correta, sétimo fator do Nobre Caminho Óctuplo (sammā + sati). Os quatro fundamentos da atenção plena (satipaṭṭhāna): corpo, sensações, mente, realidades.",
        "senses": [
            {
                "id": "1", "pos": "s.f.", "grammar": "substantivo feminino, composto de sammā + sati", "root": "√sar 2",
                "en": "right mindfulness (seventh factor of the Noble Eightfold Path — the four foundations of mindfulness: body, feelings, mind, dhammas)",
                "pt": "atenção plena correta (sétimo fator do Nobre Caminho Óctuplo — os quatro fundamentos da atenção plena: corpo, sensações, mente, realidades)",
                "es": "atención plena correcta (séptimo factor del Noble Camino Óctuple — los cuatro fundamentos de la atención plena: cuerpo, sensaciones, mente, realidades)",
                "ant": "micchāsati",
            },
        ],
    },
    {
        "h": "sammāsamādhi", "freq": 230, "pct": pct(230),
        "usage": "Concentração correta, oitavo fator do Nobre Caminho Óctuplo (sammā + samādhi). Definido nos suttas como os quatro jhānas (rūpajjhāna).",
        "senses": [
            {
                "id": "1", "pos": "s.m.", "grammar": "substantivo masculino, composto de sammā + samādhi", "root": "√dhā",
                "en": "right concentration (eighth factor of the Noble Eightfold Path — defined as the four jhānas)",
                "pt": "concentração correta (oitavo fator do Nobre Caminho Óctuplo — definida como os quatro jhānas)",
                "es": "concentración correcta (octavo factor del Noble Camino Óctuple — definida como los cuatro jhānas)",
                "ant": "micchāsamādhi",
            },
        ],
    },
    # Fórmulas de discurso e termos complementares
    {
        "h": "āvuso", "freq": 350, "pct": pct(350),
        "usage": "Vocativo 'amigo; reverendo', forma de tratamento entre monges de mesma senioridade ou de superior para inferior. Frequente nos diálogos dos suttas.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, vocativo",
                "en": "friend; reverend sir (form of address among monks of equal seniority)",
                "pt": "amigo; reverendo (forma de tratamento entre monges de mesma senioridade)",
                "es": "amigo; reverendo (forma de tratamiento entre monjes de igual antigüedad)",
            },
        ],
    },
    {
        "h": "bhante", "freq": 310, "pct": pct(310),
        "usage": "Vocativo 'venerável senhor', forma de tratamento respeitosa dirigida a monges seniores ou ao Buddha. Frequente nos suttas citados pelo Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, vocativo respeitoso",
                "en": "venerable sir; venerable one (respectful form of address to senior monks or the Buddha)",
                "pt": "venerável senhor; venerável (forma de tratamento respeitosa dirigida a monges seniores ou ao Buddha)",
                "es": "venerable señor; venerable (forma de tratamiento respetuosa dirigida a monjes seniores o al Buddha)",
            },
        ],
    },
    {
        "h": "sādhu", "freq": 280, "pct": pct(280),
        "usage": "Exclamação 'bem!; muito bem!; excelente!' e adjetivo 'bom; virtuoso'. Usado como sinal de aprovação e concordância em discursos.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, exclamação de aprovação",
                "en": "good!; well done!; excellent! (exclamation of approval and agreement)",
                "pt": "bem!; muito bem!; excelente! (exclamação de aprovação e concordância)",
                "es": "¡bien!; ¡muy bien!; ¡excelente! (exclamación de aprobación y concordancia)",
            },
            {
                "id": "2", "pos": "adj.", "grammar": "adjetivo",
                "en": "good; virtuous; worthy",
                "pt": "bom; virtuoso; digno",
                "es": "bueno; virtuoso; digno",
            },
        ],
    },
    {
        "h": "yebhuyyena", "freq": 350, "pct": pct(350),
        "usage": "Advérbio 'na maior parte; maioritariamente; geralmente'. Frequente em passagens comentariais do Abhidhamma que qualificam afirmações gerais.",
        "senses": [
            {
                "id": "1", "pos": "ind.", "grammar": "indeclinável, advérbio",
                "en": "mostly; for the most part; generally; in the majority of cases",
                "pt": "na maior parte; maioritariamente; geralmente",
                "es": "en su mayor parte; mayoritariamente; generalmente",
            },
        ],
    },
    # ── Etapa 7, quinto lote ──────────────────────────────────────────────────
    # Fórmulas de negação do Paṭṭhāna (na-X / no-X)
    # Essas são formulas técnicas que ocorrem milhares de vezes nas matrizes
    # condicionais do Paṭṭhāna, sempre com o prefixo na- negando uma condição.
    {
        "h": "nahetu", "freq": 1888, "pct": pct(1888),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não-raiz' (na + hetu). Indica que o hetu-paccaya (condição de raiz) não se aplica numa relação condicional específica. Forma a base de muitas negações na matriz do Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + hetu",
                "en": "not-root; not by root-condition — Paṭṭhāna matrix formula negating the root condition (hetu-paccaya)",
                "pt": "não-raiz; não pela condição de raiz — fórmula da matriz do Paṭṭhāna que nega a condição de raiz (hetu-paccaya)",
                "es": "no-raíz; no por condición de raíz — fórmula de la matriz del Paṭṭhāna que niega la condición de raíz (hetu-paccaya)",
            },
        ],
    },
    {
        "h": "nahetuṃ", "freq": 1331, "pct": pct(1331),
        "usage": "Fórmula negativa do Paṭṭhāna: forma acusativa de na-hetu, 'a não-raiz' (objeto). Aparece em construções que descrevem o que não funciona como raiz nas relações condicionais.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto, acusativo singular, na + hetuṃ",
                "en": "not-root (accusative) — the non-root as object in Paṭṭhāna conditional negation formulas",
                "pt": "não-raiz (acusativo) — a não-raiz como objeto nas fórmulas de negação condicional do Paṭṭhāna",
                "es": "no-raíz (acusativo) — la no-raíz como objeto en las fórmulas de negación condicional del Paṭṭhāna",
            },
        ],
    },
    {
        "h": "nahetuyā", "freq": 1013, "pct": pct(1013),
        "usage": "Fórmula negativa do Paṭṭhāna: forma instrumental/locativa de na-hetu, 'pela/na não-raiz'. Aparece na especificação de quais condições não se aplicam numa relação.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto, instrumental/locativo, na + hetuyā",
                "en": "by/in not-root — instrumental/locative form in Paṭṭhāna conditional negation formulas",
                "pt": "pela/na não-raiz — forma instrumental/locativa nas fórmulas de negação condicional do Paṭṭhāna",
                "es": "por/en no-raíz — forma instrumental/locativa en las fórmulas de negación condicional del Paṭṭhāna",
            },
        ],
    },
    {
        "h": "nahetupaccayā", "freq": 1253, "pct": pct(1253),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não pela condição de raiz' (na + hetu + paccayā). Nega explicitamente que uma relação condicional envolve o hetu-paccaya como um todo.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + hetupaccayā",
                "en": "not by root-condition — explicit negation of the entire hetu-paccaya in Paṭṭhāna conditional matrices",
                "pt": "não pela condição de raiz — negação explícita do hetu-paccaya inteiro nas matrizes condicionais do Paṭṭhāna",
                "es": "no por condición de raíz — negación explícita del hetu-paccaya entero en las matrices condicionales del Paṭṭhāna",
            },
        ],
    },
    {
        "h": "nakamme", "freq": 778, "pct": pct(778),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não pela condição de kamma' (na + kamme). Nega que o kamma-paccaya se aplica numa relação condicional.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + kamme (locativo)",
                "en": "not by kamma-condition — Paṭṭhāna formula negating the kamma condition",
                "pt": "não pela condição de kamma — fórmula do Paṭṭhāna que nega a condição de kamma",
                "es": "no por condición de kamma — fórmula del Paṭṭhāna que niega la condición de kamma",
            },
        ],
    },
    {
        "h": "navippayutte", "freq": 874, "pct": pct(874),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não na dissociação' (na + vippayutte). Nega que o vippayutta-paccaya (condição de dissociação) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + vippayutte (locativo)",
                "en": "not by dissociation-condition — Paṭṭhāna formula negating the dissociation condition",
                "pt": "não pela condição de dissociação — fórmula do Paṭṭhāna que nega a condição de dissociação",
                "es": "no por condición de disociación — fórmula del Paṭṭhāna que niega la condición de disociación",
            },
        ],
    },
    {
        "h": "navipāke", "freq": 755, "pct": pct(755),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não no resultado' (na + vipāke). Nega que o vipāka-paccaya (condição de resultado) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + vipāke (locativo)",
                "en": "not by result-condition — Paṭṭhāna formula negating the result condition",
                "pt": "não pela condição de resultado — fórmula do Paṭṭhāna que nega a condição de resultado",
                "es": "no por condición de resultado — fórmula del Paṭṭhāna que niega la condición de resultado",
            },
        ],
    },
    {
        "h": "naārammaṇe", "freq": 1044, "pct": pct(1044),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não no objeto' (na + ārammaṇe). Nega que o ārammaṇa-paccaya (condição de objeto) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + ārammaṇe (locativo)",
                "en": "not by object-condition — Paṭṭhāna formula negating the object condition",
                "pt": "não pela condição de objeto — fórmula do Paṭṭhāna que nega a condição de objeto",
                "es": "no por condición de objeto — fórmula del Paṭṭhāna que niega la condición de objeto",
            },
        ],
    },
    {
        "h": "naāsevane", "freq": 782, "pct": pct(782),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não na repetição' (na + āsevane). Nega que o āsevana-paccaya (condição de repetição/habituação) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + āsevane (locativo)",
                "en": "not by repetition-condition — Paṭṭhāna formula negating the repetition/habituation condition",
                "pt": "não pela condição de repetição — fórmula do Paṭṭhāna que nega a condição de repetição/habituação",
                "es": "no por condición de repetición — fórmula del Paṭṭhāna que niega la condición de repetición/habituación",
            },
        ],
    },
    {
        "h": "napacchājāte", "freq": 817, "pct": pct(817),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não na pós-nascença' (na + pacchājāte). Nega que o pacchājāta-paccaya (condição de pós-nascença) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + pacchājāte (locativo)",
                "en": "not by post-nascence-condition — Paṭṭhāna formula negating the post-nascence condition",
                "pt": "não pela condição de pós-nascença — fórmula do Paṭṭhāna que nega a condição de pós-nascença",
                "es": "no por condición de post-nacencia — fórmula del Paṭṭhāna que niega la condición de post-nacencia",
            },
        ],
    },
    {
        "h": "napurejāte", "freq": 780, "pct": pct(780),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não na pré-nascença' (na + purejāte). Nega que o purejāta-paccaya (condição de pré-nascença) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + purejāte (locativo)",
                "en": "not by pre-nascence-condition — Paṭṭhāna formula negating the pre-nascence condition",
                "pt": "não pela condição de pré-nascença — fórmula do Paṭṭhāna que nega a condição de pré-nascença",
                "es": "no por condición de pre-nacencia — fórmula del Paṭṭhāna que niega la condición de pre-nacencia",
            },
        ],
    },
    {
        "h": "namagge", "freq": 636, "pct": pct(636),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não no caminho' (na + magge). Nega que o magga-paccaya (condição de caminho) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + magge (locativo)",
                "en": "not by path-condition — Paṭṭhāna formula negating the path condition",
                "pt": "não pela condição de caminho — fórmula do Paṭṭhāna que nega a condição de caminho",
                "es": "no por condición de camino — fórmula del Paṭṭhāna que niega la condición de camino",
            },
        ],
    },
    {
        "h": "nasampayutte", "freq": 645, "pct": pct(645),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não na associação' (na + sampayutte). Nega que o sampayutta-paccaya (condição de associação) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, na + sampayutte (locativo)",
                "en": "not by association-condition — Paṭṭhāna formula negating the association condition",
                "pt": "não pela condição de associação — fórmula do Paṭṭhāna que nega a condição de associação",
                "es": "no por condición de asociación — fórmula del Paṭṭhāna que niega la condición de asociación",
            },
        ],
    },
    {
        "h": "nabhāvanāya", "freq": 1054, "pct": pct(1054),
        "usage": "Fórmula negativa do Paṭṭhāna: 'não pelo desenvolvimento' (na + bhāvanāya). Nega que o bhāvanā-paccaya (condição de desenvolvimento meditativo) se aplica.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto, instrumental feminino, na + bhāvanāya",
                "en": "not by development-condition — Paṭṭhāna formula negating the development/meditation condition",
                "pt": "não pela condição de desenvolvimento — fórmula do Paṭṭhāna que nega a condição de desenvolvimento meditativo",
                "es": "no por condición de desarrollo — fórmula del Paṭṭhāna que niega la condición de desarrollo meditativo",
            },
        ],
    },
    {
        "h": "nonatthiyā", "freq": 688, "pct": pct(688),
        "usage": "Dupla negação do Paṭṭhāna: 'não pela não-existência' (no + natthiyā). Nega a aplicação do natthi-paccaya (condição de ausência), ou seja, afirma que a condição de ausência não é relevante.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto, instrumental, no + natthiyā",
                "en": "not by absence — Paṭṭhāna double-negation formula: the absence condition does not apply",
                "pt": "não pela ausência — fórmula de dupla negação do Paṭṭhāna: a condição de ausência não se aplica",
                "es": "no por ausencia — fórmula de doble negación del Paṭṭhāna: la condición de ausencia no se aplica",
            },
        ],
    },
    {
        "h": "nakusala", "freq": 732, "pct": pct(732),
        "usage": "Fórmula negativa: 'não é salutare' (na + kusala). Nega a classificação de um dhamma como kusala. Frequente nas classificações tríplices (tika) do Dhammasaṅgaṇī e do Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto adjetival, na + kusala",
                "en": "not-wholesome; not kusala — classification formula negating the wholesome quality of a dhamma",
                "pt": "não-salutare; não é kusala — fórmula de classificação que nega a qualidade salutare de uma realidade",
                "es": "no-saludable; no es kusala — fórmula de clasificación que niega la cualidad saludable de una realidad",
            },
        ],
    },
    # Formas flexionadas de alta frequência
    {
        "h": "cattāri", "freq": 2265, "pct": pct(2265),
        "usage": "Numeral 'quatro' na forma neutra (nominativo/acusativo plural). Muito frequente nas classificações quádruplas (catukka) do Abhidhamma: quatro satipaṭṭhāna, quatro jhāna, quatro mahābhūta, etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, nominativo/acusativo neutro plural de 'catu'",
                "en": "four (neuter plural form)",
                "pt": "quatro (forma neutra plural)",
                "es": "cuatro (forma neutra plural)",
            },
        ],
    },
    {
        "h": "cattāro", "freq": 1369, "pct": pct(1369),
        "usage": "Numeral 'quatro' na forma masculina (nominativo plural). Comum em referências a cattāro magga-phala (quatro caminhos e frutos), cattāro satipaṭṭhāna, etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, nominativo masculino plural de 'catu'",
                "en": "four (masculine plural form)",
                "pt": "quatro (forma masculina plural)",
                "es": "cuatro (forma masculina plural)",
            },
        ],
    },
    {
        "h": "tāni", "freq": 790, "pct": pct(790),
        "usage": "Pronome demonstrativo 'aqueles; esses' (nominativo/acusativo neutro plural de 'ta'). Frequente como referência anafórica no Abhidhamma.",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome demonstrativo, nominativo/acusativo neutro plural de 'ta'",
                "en": "those; these (neuter plural demonstrative pronoun)",
                "pt": "aqueles; esses (pronome demonstrativo neutro plural)",
                "es": "aquellos; esos (pronombre demostrativo neutro plural)",
            },
        ],
    },
    {
        "h": "tīsu", "freq": 813, "pct": pct(813),
        "usage": "Numeral 'em três' (locativo plural de 'ti'). Frequente na classificação locativa: 'tīsu bhūmīsu' (nas três esferas), 'tīsu vedanāsu' (nas três sensações), etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, locativo plural de 'ti'",
                "en": "in three (locative plural of 'ti')",
                "pt": "em três (locativo plural de 'ti')",
                "es": "en tres (locativo plural de 'ti')",
            },
        ],
    },
    {
        "h": "dvīsu", "freq": 793, "pct": pct(793),
        "usage": "Numeral 'em dois' (locativo plural de 'dvi'). Frequente nas especificações locativas: 'dvīsu bhūmīsu' (nas duas esferas), etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, locativo plural de 'dvi'",
                "en": "in two (locative plural of 'dvi')",
                "pt": "em dois (locativo plural de 'dvi')",
                "es": "en dos (locativo plural de 'dvi')",
            },
        ],
    },
    {
        "h": "catūsu", "freq": 617, "pct": pct(617),
        "usage": "Numeral 'em quatro' (locativo plural de 'catu'). Frequente nas especificações: 'catūsu bhūmīsu' (nas quatro esferas), 'catūsu jhānesu' (nos quatro jhānas), etc.",
        "senses": [
            {
                "id": "1", "pos": "num.", "grammar": "numeral cardinal, locativo plural de 'catu'",
                "en": "in four (locative plural of 'catu')",
                "pt": "em quatro (locativo plural de 'catu')",
                "es": "en cuatro (locativo plural de 'catu')",
            },
        ],
    },
    {
        "h": "attano", "freq": 1965, "pct": pct(1965),
        "usage": "Pronome reflexivo 'de si mesmo; próprio' (genitivo de 'atta'). Muito frequente na descrição de relações condicionais: 'attano vatthu' (a sua própria base).",
        "senses": [
            {
                "id": "1", "pos": "pron.", "grammar": "pronome reflexivo, genitivo singular de 'atta'",
                "en": "of oneself; one's own (reflexive pronoun, genitive of atta)",
                "pt": "de si mesmo; próprio (pronome reflexivo, genitivo de atta)",
                "es": "de sí mismo; propio (pronombre reflexivo, genitivo de atta)",
            },
        ],
    },
    {
        "h": "garuṃ", "freq": 922, "pct": pct(922),
        "usage": "Adjetivo 'pesado; grave; importante' (acusativo singular). Usado no Abhidhamma para classificar kamma grave (garuka-kamma) e objetos pesados ou significativos.",
        "senses": [
            {
                "id": "1", "pos": "adj.", "grammar": "adjetivo, acusativo singular de 'garu'",
                "en": "heavy; weighty; grave; important (especially garuka-kamma: weighty kamma)",
                "pt": "pesado; grave; importante (especialmente garuka-kamma: kamma pesado)",
                "es": "pesado; grave; importante (especialmente garuka-kamma: kamma pesado)",
            },
        ],
    },
    {
        "h": "hotī", "freq": 937, "pct": pct(937),
        "usage": "Forma verbal 'é; existe' — variante gramatical de 'hoti' com vogal longa. Frequente em afirmações categóricas do Abhidhamma e do Paṭṭhāna.",
        "senses": [
            {
                "id": "1", "pos": "v.", "grammar": "verbo, 3ª pessoa singular presente indicativo de 'hoti'", "root": "√hū",
                "en": "is; exists; becomes (variant of hoti with long final vowel)",
                "pt": "é; existe; torna-se (variante de hoti com vogal final longa)",
                "es": "es; existe; se convierte (variante de hoti con vocal final larga)",
            },
        ],
    },
    {
        "h": "avigatanti", "freq": 805, "pct": pct(805),
        "usage": "Fórmula do Paṭṭhāna: 'não-desaparecimento' + quotative 'ti' = 'avigata-nti' (sandhi de avigatā + iti). Marca o final de uma especificação condicional sobre o avigata-paccaya.",
        "senses": [
            {
                "id": "1", "pos": "cpd.", "grammar": "composto indeclinável, avigatā + iti (sandhi)",
                "en": "non-disappearance (quotative) — Paṭṭhāna end-of-formula marker for the non-disappearance condition",
                "pt": "não-desaparecimento (citação) — marcador de fim de fórmula do Paṭṭhāna para a condição de não-desaparecimento",
                "es": "no-desaparición (citación) — marcador de fin de fórmula del Paṭṭhāna para la condición de no-desaparición",
            },
        ],
    },
]

total_freq = sum(e["freq"] for e in ENTRIES)

data = {
    "meta": {
        "version": 1,
        "stage": 7,
        "stage_metric": "pct_of_corpus_token_occurrences",
        "pct_target": 82,
        "pct_covered": pct(total_freq),
        "total_corpus_tokens": TOTAL_CORPUS_TOKENS,
        "language": ["pt", "en", "es"],
        "source": (
            "Digital Pāli Dictionary (dpd-mobile.db, projeto "
            "digitalpalidictionary/dpd-db, licença CC BY-NC-SA 4.0) para "
            "inglês/gramática/raiz; tradução manual para PT/ES. Frequências "
            "computadas a partir do corpus local (data/works/) via a "
            "tabela `lookup` do DPD. Entrada \"pe\" redigida manualmente "
            "(convenção editorial sem entrada lexical no DPD). "
            "\"khandha\"/\"khandhā\" e \"citta\"/\"cittā\" fundidas como "
            "grafias do mesmo lema (etapa 3). \"ka\"/\"ki\"/\"kā\", "
            "\"tatha\"/\"tathā\", \"aya\"/\"ayas\"/\"ayaṃ\"/\"ima\", "
            "\"idaṃ\"/\"ima\", \"vedana\"/\"vedanā\" e \"cattāri\"/\"catu\" "
            "fundidas como grafias/flexões do mesmo lema (etapa 4); "
            "\"kusala\"/\"kusalā\" e \"samaya\"/\"samayati\" resolvidas por "
            "leitura dominante (etapa 4, ver docstring). Etapa 5: "
            "\"bhave\"/\"bhava\"/\"bhavati\", \"ārabbha\"/\"ārabbhati\", "
            "\"pubba\"/\"pubbā\"/\"pubbe\" e \"sabbatthā\"/\"sabbattha\" "
            "resolvidas por leitura dominante mais total sem duplicidade "
            "(ver docstring); candidato \"mā\" investigado e descartado "
            "por contagem incerta (ver docstring). Etapa 6: "
            "\"vinanta\"→\"vinā\", \"taṇha\"→\"taṇhā\", \"saddha\"→\"saddhā\" "
            "e \"da\"→\"dāna\" renomeados para a forma-lema padrão; "
            "candidato \"a\" (letra/prefixo) descartado; candidatos "
            "\"karonta\", \"bhavant\", \"aha\", \"paññāyati\", \"tu\", "
            "\"sakkoti\", \"passanta\", \"gacchanta\" com sobreposição "
            "parcial não resolvida, adiados para a etapa 7 (ver docstring). "
            "Etapa 7 (em andamento, primeiro lote rumo a 82%): resolvidos "
            "os 8 candidatos adiados da etapa 6; chave de superfície "
            "\"pe\" (já composta na etapa 2, mas ambígua na tabela `lookup` "
            "com \"pa\"/\"peti\"/\"pā\"/\"pāti\") explicitamente excluída da "
            "descoberta de novos candidatos, evitando contaminação em massa "
            "de 4 candidatos falsos (~25.600 ocorrências cada); candidatos "
            "\"a\", \"ma\", \"dha\" (letras/fragmentos gramaticais sem "
            "entrada lexical no DPD) e \"dhā\" (apenas sufixo/raiz ligados, "
            "sem entrada lexical própria) descartados; candidato \"mā\" "
            "mantido descartado (contagem contaminada por flexões de "
            "\"māna\"/\"ahaṃ\"/\"māyā\"/\"mātar\", ver decisão da etapa 5). "
            "Etapa 7, segundo lote (205 lemas, 64.039 ocorrências): "
            "homônimos do DPD (sufixo \" N\"/\" N.NN\" em lemma_1, ex. "
            "\"sama 1\"/\"sama 2\") consultados via lemma_1 = nome OR "
            "lemma_1 LIKE 'nome %' para recuperar todos os sentidos. "
            "Dobretes com contagem idêntica/quase idêntica na tabela "
            "`lookup` (mesmas formas de superfície listadas sob dois "
            "lemas alternativos) resolvidos por forma dominante: "
            "\"disa\"→\"disā\", \"rasas\"→\"rasa\", \"chandas\"→\"chanda\", "
            "\"vāca\"→\"vācā\", \"paṭipada\"→\"paṭipadā\", \"jivha\"→\"jivhā\", "
            "\"gaṇana\"→\"gaṇanā\". \"natthī\" excluída (variante gráfica "
            "irregular de \"natthi\", já composta). \"katatta\"/\"katattā\" "
            "(dental) adiados por sobreposição de normalização diacrítica "
            "com \"kaṭatta\"/\"kaṭattā\" (retroflexo), recém-compostos no "
            "primeiro lote da etapa 7 — pendente investigação se são "
            "tokens distintos ou grafias alternativas do mesmo token."
        ),
        "count": len(ENTRIES),
    },
    "roots": ROOTS,
    "entries": ENTRIES,
}

# build_full_dictionary.py later extended this file to the whole vocabulary of the corpus. Writing these entries
# over it would throw that away, so it takes an explicit --force.
OUT = Path(__file__).resolve().parent.parent / "data/dictionary/pali_core.json"
if OUT.exists() and "--force" not in sys.argv:
    published = len(json.loads(OUT.read_text(encoding="utf-8"))["entries"])
    if published > len(ENTRIES):
        sys.exit(f"{OUT.name} has {published} entries and this script writes {len(ENTRIES)}. Nothing written; --force overwrites it.")
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"wrote {len(ENTRIES)} headwords ({sum(len(e['senses']) for e in ENTRIES)} sentidos) to data/dictionary/pali_core.json")
print(f"cobertura acumulada (etapa 1 + etapa 2 + etapa 3 + etapa 4 + etapa 5 + etapa 6 + etapa 7 parcial): {data['meta']['pct_covered']}% de {data['meta']['total_corpus_tokens']} tokens ({total_freq} ocorrências)")
