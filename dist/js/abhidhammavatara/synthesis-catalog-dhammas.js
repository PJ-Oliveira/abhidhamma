export const L = (pt, en, es) => ({ pt, en, es });
export function makeEdges(role, topPali, topAttr, rightPali, rightAttr, bottomPali, bottomAttr, leftPali, leftAttr) {
    return {
        top: { side: "top", criterion: "lakkhana", role, paliLabel: topPali, attribute: topAttr },
        right: { side: "right", criterion: "rasa", role, paliLabel: rightPali, attribute: rightAttr },
        bottom: { side: "bottom", criterion: "paccupatthana", role, paliLabel: bottomPali, attribute: bottomAttr },
        left: { side: "left", criterion: "padatthana", role, paliLabel: leftPali, attribute: leftAttr },
    };
}
const DIV_ANNASAMANA = L("Aññasamāna (13 Variáveis)", "Aññasamāna (13 Ethically Variable)", "Aññasamāna (13 Variables)");
const DIV_AKUSALA_CET = L("Akusala Cetasika (14 Akusala)", "Akusala Cetasika (14 Unwholesome)", "Akusala Cetasika (14 Akusala)");
const DIV_SOBHANA_CET = L("Sobhana Cetasika (25 Belos)", "Sobhana Cetasika (25 Beautiful)", "Sobhana Cetasika (25 Bellos)");
const SUB_SABBACITTA = L("Sabbacittasādhāraṇa (7 Universais)", "Sabbacittasādhāraṇa (7 Universals)", "Sabbacittasādhāraṇa (7 Universales)");
const SUB_PAKINNAKA = L("Pakiṇṇaka (6 Ocasionais)", "Pakiṇṇaka (6 Occasionals)", "Pakiṇṇaka (6 Ocasionales)");
const SUB_AKUSALA_UNIV = L("Sabba-akusalasādhāraṇa (4 Comuns Akusala)", "Sabba-akusalasādhāraṇa (4 Unwholesome Universals)", "Sabba-akusalasādhāraṇa (4 Comunes Akusala)");
const SUB_LOBHA_TIKA = L("Lobha-tika (3 da Avidez)", "Lobha-tika (3 Greed Triad)", "Lobha-tika (3 de la Avidez)");
const SUB_DOSA_CATUKKA = L("Dosa-catukka (4 da Aversão)", "Dosa-catukka (4 Aversion Quartet)", "Dosa-catukka (4 de la Aversión)");
const SUB_THINA_MIDDHA = L("Thīna-middha (2 do Torpor)", "Thīna-middha (2 Sloth-Torpor Dyad)", "Thīna-middha (2 del Torpor)");
const SUB_VICIKICCHA = L("Vicikicchā (1 da Perplexidade)", "Vicikicchā (1 Doubt)", "Vicikicchā (1 de la Duda)");
const SUB_SOBHANA_UNIV = L("Sobhanasādhāraṇa (19 Comuns Belos)", "Sobhanasādhāraṇa (19 Beautiful Universals)", "Sobhanasādhāraṇa (19 Comunes Bellos)");
const SUB_VIRATI = L("Virati (3 Abstinências)", "Virati (3 Abstinences)", "Virati (3 Abstinencias)");
const SUB_APPAMANNA = L("Appamaññā (2 Ilimitados)", "Appamaññā (2 Illimitables)", "Appamaññā (2 Ilimitados)");
const SUB_PANNINDRIYA = L("Paññindriya (1 Faculdade da Sabedoria)", "Paññindriya (1 Wisdom Faculty)", "Paññindriya (1 Facultad de Sabiduría)");
const AKUSALA_IDS = [
    "ct_14", "ct_15", "ct_16", "ct_17", "ct_18", "ct_19", "ct_20",
    "ct_21", "ct_22", "ct_23", "ct_24", "ct_25", "ct_26", "ct_27",
];
const SOBHANA_IDS = [
    "ct_28", "ct_29", "ct_30", "ct_31", "ct_32", "ct_33", "ct_34",
    "ct_35", "ct_36", "ct_37", "ct_38", "ct_39", "ct_40", "ct_41",
    "ct_42", "ct_43", "ct_44", "ct_45", "ct_46", "ct_47", "ct_48",
    "ct_49", "ct_50", "ct_51", "ct_52",
];
const CETASIKA_SEEDS = [
    {
        id: "ct_01", code: "CT-PH", paliName: "Phassa",
        gloss: L("Contato", "Contact", "Contacto"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Phusana · Sabbacitta", lakkhana: L("Tocar o objeto na confluência cognitiva", "Touching the object in cognitive confluence", "Tocar el objeto en confluencia cognitiva"),
        rasaPali: "Saṅghaṭṭana-rasa", rasa: L("Impacto entre base, objeto e consciência", "Impingement uniting base, object, and consciousness", "Impacto entre base, objeto y conciencia"),
        paccPali: "Sannipāta · Ekuppāda", pacc: L("Concorrência tríplice em co-emergência", "Concurrence of the triad in co-arising", "Concurrencia triple en co-emergencia"),
        padPali: "Āpāthagata-visaya", pad: L("Objeto entrado no campo cognitivo de qualquer citta", "Object within the cognitive avenue of any citta", "Objeto en el campo cognitivo de cualquier citta"),
    },
    {
        id: "ct_02", code: "CT-VD", paliName: "Vedanā",
        gloss: L("Sensação", "Feeling", "Sensación"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Vediyita · Sabbacitta", lakkhana: L("Sentir o teor afetivo do objeto", "Experiencing the affective tone of the object", "Sentir el tono afectivo del objeto"),
        rasaPali: "Anubhavana-rasa", rasa: L("Saborear o aspecto desejável, indesejável ou neutro", "Savoring the desirable, undesirable, or neutral aspect", "Saborear el aspecto deseable, indeseable o neutro"),
        paccPali: "Cetasika-assāda", pacc: L("Fruição mental co-nascida com a consciência", "Mental gratification co-arisen with consciousness", "Fruición mental co-nacida con la conciencia"),
        padPali: "Phassa-padaṭṭhānā", pad: L("Contato concomitante em toda consciência", "Concomitant contact in every consciousness", "Contacto concomitante en toda conciencia"),
    },
    {
        id: "ct_03", code: "CT-SN", paliName: "Saññā",
        gloss: L("Percepção", "Perception", "Percepción"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Sañjānana · Sabbacitta", lakkhana: L("Perceber e demarcar marcas distintivas", "Perceiving distinguishing marks of the object", "Percibir marcas distintivas del objeto"),
        rasaPali: "Nimitta-karaṇa-rasa", rasa: L("Assinalar um sinal para reconhecimento posterior", "Making a sign as condition for recognizing again", "Señalar una marca para reconocimiento ulterior"),
        paccPali: "Abhinivesa · Ekuppāda", pacc: L("Interpretação conforme a marca apreendida", "Interpreting via the apprehended mark", "Interpretación según la marca aprehendida"),
        padPali: "Yathāupaṭṭhita-visaya", pad: L("Objeto tal como comparece perante o citta", "The object just as it appears before citta", "El objeto tal como aparece ante el citta"),
    },
    {
        id: "ct_04", code: "CT-CT", paliName: "Cetanā",
        gloss: L("Volição", "Volition", "Volición"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Cetayita · Sabbacitta", lakkhana: L("Coordenar intencionalmente os fatores associados", "Volitionally coordinating associated factors", "Coordinar intencionalmente los factores asociados"),
        rasaPali: "Āyūhana-rasa", rasa: L("Acumular e mobilizar os co-emergentes na tarefa", "Accumulating and marshaling co-arisen dhammas", "Acumular y movilizar los co-emergentes"),
        paccPali: "Saṃvidahana · Ekuppāda", pacc: L("Direção executiva dos concomitantes", "Organizing direction of concomitants", "Dirección organizadora de los concomitantes"),
        padPali: "Sampayutta-dhamma", pad: L("Consciência e fatores co-nascidos", "Co-arisen consciousness and associated factors", "Conciencia y factores co-nacidos"),
    },
    {
        id: "ct_05", code: "CT-EK", paliName: "Ekaggatā",
        gloss: L("Unificação", "One-Pointedness", "Unificación"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Avikkhepa · Sabbacitta", lakkhana: L("Não-dispersão sobre um único objeto", "Non-distraction upon a single object", "No dispersión sobre un único objeto"),
        rasaPali: "Sahajāta-sampiṇḍana", rasa: L("Congregar os fatores co-nascidos como água que une pó", "Uniting co-arisen dhammas as water binds bath-powder", "Congregar los co-nacidos como el agua une el polvo"),
        paccPali: "Upasama · Ekuppāda", pacc: L("Quietude e estabilidade focal", "Peacefulness and focal steadiness", "Quietud y estabilidad focal"),
        padPali: "Sukha-visesato", pad: L("Suporte cognitivo — especialmente felicidade em samādhi", "Cognitive basis — especially happiness in concentration", "Soporte cognitivo — especialmente dicha en samādhi"),
    },
    {
        id: "ct_06", code: "CT-JV", paliName: "Jīvitindriya",
        gloss: L("Faculdade Vital Mental", "Mental Life Faculty", "Facultad Vital Mental"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Anupālana · Sabbacitta", lakkhana: L("Sustentar vitalmente as realidades mentais co-nascidas", "Maintaining co-arisen mental realities", "Sostener vitalmente las realidades mentales co-nacidas"),
        rasaPali: "Pavattana-rasa", rasa: L("Fazer transcorrer os concomitantes do nascimento à cessação", "Making concomitants occur from arising to cessation", "Hacer transcurrir los concomitantes"),
        paccPali: "Ṭhapana · Ekuppāda", pacc: L("Estabelecimento da continuidade momentânea", "Establishing momentary presence of co-arisen states", "Establecimiento de la presencia momentánea"),
        padPali: "Yapetabba-arūpadhamma", pad: L("Realidades imateriais que devem ser mantidas vivas", "Immaterial dhammas requiring vital maintenance", "Realidades inmateriales por mantener"),
    },
    {
        id: "ct_07", code: "CT-MN", paliName: "Manasikāra",
        gloss: L("Atenção", "Attention", "Atención"), subgroup: "sabbacittasadharana",
        lakkhanaPali: "Sāraṇa · Sabbacitta", lakkhana: L("Conduzir a mente diretamente ao objeto", "Conducting the mind directly onto the object", "Conducir la mente directamente al objeto"),
        rasaPali: "Ārammaṇa-paṭipādana", rasa: L("Atrelar os fatores associados ao objeto como cocheiro", "Yoking associated factors to the object like a charioteer", "Uncir los factores asociados al objeto como auriga"),
        paccPali: "Abhimukhabhāva", pacc: L("Orientação frontal perante o objeto", "Confrontation face-to-face with the object", "Orientación frontal ante el objeto"),
        padPali: "Ārammaṇa-nissita-citta", pad: L("Objeto presente a qualquer consciência", "Object present to any consciousness", "Objeto presente a cualquier conciencia"),
    },
    {
        id: "ct_08", code: "CT-VT", paliName: "Vitakka",
        gloss: L("Aplicação Inicial", "Initial Application", "Aplicación Inicial"), subgroup: "pakinnaka",
        lakkhanaPali: "Abhiniropana · 55 Citta", lakkhana: L("Assentar a mente sobre o objeto", "Directing and mounting the mind onto the object", "Asentar la mente sobre el objeto"),
        rasaPali: "Āhanana-pariyāhanana", rasa: L("Tocar e golpear repetidamente o objeto", "Striking at and threshing the object", "Golpear y tantear el objeto"),
        paccPali: "Ārammaṇa-ānayana", pacc: L("Condução da consciência até o objeto", "Bringing consciousness onto the object", "Conducción de la conciencia al objeto"),
        padPali: "Pañcaviññāṇa-vajjita", pad: L("Citta compatível (ausente nas 10 sensoriais e ≥ 2º jhāna)", "Compatible citta (absent in 10 sense-cittas & ≥ 2nd jhāna)", "Citta compatible (ausente en 10 sensoriales y ≥ 2º jhāna)"),
    },
    {
        id: "ct_09", code: "CT-VC", paliName: "Vicāra",
        gloss: L("Aplicação Sustentada", "Sustained Application", "Aplicación Sostenida"), subgroup: "pakinnaka",
        lakkhanaPali: "Anomajjana · 66 Citta", lakkhana: L("Examinar continuamente o objeto já tocado", "Continued stroking and examination of the object", "Examinar continuamente el objeto"),
        rasaPali: "Anusañcaraṇa-rasa", rasa: L("Manter os cetasikas engajados no objeto", "Keeping co-arisen mental factors anchored thereon", "Mantener los cetasikas anclados en el objeto"),
        paccPali: "Cittassa anuppabandha", pacc: L("Continuidade aderente da consciência", "Continued anchoring of consciousness", "Continuidad adherente de la conciencia"),
        padPali: "Tatiyajjhānādi-vajjita", pad: L("Citta compatível (ausente nas 10 sensoriais e ≥ 3º jhāna)", "Compatible citta (absent in 10 sense-cittas & ≥ 3rd jhāna)", "Citta compatible (ausente en 10 sensoriales y ≥ 3º jhāna)"),
    },
    {
        id: "ct_10", code: "CT-AD", paliName: "Adhimokkha",
        gloss: L("Decisão", "Decision", "Decisión"), subgroup: "pakinnaka",
        lakkhanaPali: "Sanniṭṭhāna · 78 Citta", lakkhana: L("Convicção decisória sobre o objeto como pilar de pedra", "Decisive conviction regarding the object like a stone pillar", "Convicción decisoria como pilar de piedra"),
        rasaPali: "Asaṃsappana-rasa", rasa: L("Não vacilar perante o objeto", "Not wobbling or hesitating before the object", "No vacilar ante el objeto"),
        paccPali: "Nicchaya · Ekuppāda", pacc: L("Determinação firme", "Decisiveness", "Determinación firme"),
        padPali: "Vicikicchā-vippayutta", pad: L("Objeto a decidir (incompatível com vicikicchā e 10 sensoriais)", "Object to decide (incompatible with doubt & 10 sense-cittas)", "Objeto por decidir (incompatible con duda y 10 sensoriales)"),
        exclusive: ["ct_27"],
    },
    {
        id: "ct_11", code: "CT-VR", paliName: "Vīriya",
        gloss: L("Energia", "Energy", "Energía"), subgroup: "pakinnaka",
        lakkhanaPali: "Ussahana · 73 Citta", lakkhana: L("Esforço vigoroso e sustentação corajosa", "Marshaling effort and courageous exertion", "Esfuerzo vigoroso y sostén valeroso"),
        rasaPali: "Upatthambhana-rasa", rasa: L("Escorar os fatores co-nascidos impedindo o colapso", "Supporting co-arisen states so they do not collapse", "Apuntalar los factores co-nacidos"),
        paccPali: "Asaṃsīdana · Ekuppāda", pacc: L("Não-afundamento", "Non-collapse", "No hundimiento"),
        padPali: "Saṃvega-vīriyārambha", pad: L("Urgência ou base de esforço (ausente em 16 ahetukas)", "Urgency or ground for effort (absent in 16 rootless cittas)", "Base de esfuerzo (ausente en 16 ahetukas)"),
    },
    {
        id: "ct_12", code: "CT-PT", paliName: "Pīti",
        gloss: L("Júbilo", "Zest / Rapture", "Júbilo"), subgroup: "pakinnaka",
        lakkhanaPali: "Sampiyāyana · Somanassa", lakkhana: L("Satisfação entusiástica pelo objeto", "Endearing delight in the object", "Deleite entusiasta en el objeto"),
        rasaPali: "Kāyacitta-pīṇana", rasa: L("Refrescar e permear mente e corpo", "Refreshing and pervading body and mind", "Refrescar e impregnar cuerpo y mente"),
        paccPali: "Odaggya · Ekuppāda", pacc: L("Exultação", "Elation", "Exultación"),
        padPali: "Somanassa-sahagata", pad: L("Citta alegre até o 3º jhāna (incompatível com dosa)", "Joyful citta up to 3rd jhāna (incompatible with aversion)", "Citta gozoso hasta el 3º jhāna (incompatible con aversión)"),
        exclusive: ["ct_21", "ct_22", "ct_23", "ct_24", "ct_27"],
    },
    {
        id: "ct_13", code: "CT-CH", paliName: "Chanda",
        gloss: L("Desejo de Agir", "Desire-to-Act", "Deseo de Actuar"), subgroup: "pakinnaka",
        lakkhanaPali: "Kattukamyatā · 69 Citta", lakkhana: L("Aspiração ativa de realizar ou alcançar o objeto", "Wish-to-do toward the object", "Deseo activo de realizar respecto al objeto"),
        rasaPali: "Ārammaṇa-pariyesana", rasa: L("Estender a mão mental em busca do objeto", "Searching for and reaching out to the object", "Extenderse en busca del objeto"),
        paccPali: "Ārammaṇena atthikatā", pacc: L("Necessidade voltada ao objeto", "Needfulness for the object", "Necesidad orientada al objeto"),
        padPali: "Sahetuka-amohamūla", pad: L("Objeto almejado (ausente nos 18 ahetukas e 2 mohamūla)", "Desired object (absent in 18 ahetukas & 2 delusion-rooted)", "Objeto deseado (ausente en 18 ahetukas y 2 mohamūla)"),
        exclusive: ["ct_27"],
    },
    {
        id: "ct_14", code: "CT-MH", paliName: "Moha",
        gloss: L("Delusão", "Delusion", "Ilusión"), subgroup: "akusala_universal",
        lakkhanaPali: "Cittassa andhabhāva", lakkhana: L("Cegueira mental e não-conhecimento da natureza real", "Mental blindness and non-penetration of intrinsic nature", "Ceguera mental y desconocimiento de la naturaleza real"),
        rasaPali: "Asampaṭivedha-rasa", rasa: L("Encobrir a natureza própria do objeto", "Concealing the true nature of the object", "Encubrir la naturaleza propia del objeto"),
        paccPali: "Asammāpaṭipatti", pacc: L("Ausência de reta compreensão", "Absence of right understanding", "Ausencia de recta comprensión"),
        padPali: "Ayoniso-manasikāra", pad: L("Atenção imprópria nos 12 akusala cittas", "Unwise attention across all 12 unwholesome cittas", "Atención impropia en los 12 akusala cittas"),
        exclusive: SOBHANA_IDS,
    },
    {
        id: "ct_15", code: "CT-AH", paliName: "Ahirika",
        gloss: L("Despudor Moral", "Shamelessness", "Desvergüenza Moral"), subgroup: "akusala_universal",
        lakkhanaPali: "Ajigucchana · Akusala", lakkhana: L("Ausência de repulsa por condutas vis", "No disgust at bodily or verbal misconduct", "Ausencia de repugnancia ante la mala conducta"),
        rasaPali: "Pāpakaraṇa-rasa", rasa: L("Praticar ações akusala sem pudor", "Doing evil deeds without modesty", "Realizar acciones akusala sin pudor"),
        paccPali: "Asaṅkoca · Akusala", pacc: L("Não recuar diante do mal", "Not shrinking away from evil", "No retroceder ante el mal"),
        padPali: "Attāgārava-abhāva", pad: L("Falta de autorrespeito (nos 12 akusala cittas)", "Lack of self-respect (in all 12 unwholesome cittas)", "Falta de autorrespeto (en los 12 akusala cittas)"),
        exclusive: SOBHANA_IDS,
    },
    {
        id: "ct_16", code: "CT-AO", paliName: "Anottappa",
        gloss: L("Destemor Moral", "Moral Recklessness", "Imprudencia Moral"), subgroup: "akusala_universal",
        lakkhanaPali: "Abhayadassitā · Akusala", lakkhana: L("Ausência de temor perante as consequências akusala", "Untrembling recklessness regarding evil deeds", "Ausencia de temor moral ante lo akusala"),
        rasaPali: "Pāpesu anuttāsa", rasa: L("Lançar-se ao mal como mariposa ao fogo", "Plunging into evil like a moth into flame", "Lanzarse al mal como polilla al fuego"),
        paccPali: "Asaṅkoca-vipāka", pacc: L("Destemor imprudente", "Absence of dread", "Falta de temor moral"),
        padPali: "Parāgārava-abhāva", pad: L("Falta de respeito ao próximo (nos 12 akusala cittas)", "Lack of respect for others (in all 12 unwholesome cittas)", "Falta de respeto por otros (en los 12 akusala cittas)"),
        exclusive: SOBHANA_IDS,
    },
    {
        id: "ct_17", code: "CT-UD", paliName: "Uddhacca",
        gloss: L("Agitação", "Restlessness", "Agitación"), subgroup: "akusala_universal",
        lakkhanaPali: "Avūpasama · Akusala", lakkhana: L("Inquietação mental como água agitada pelo vento", "Disquietude of mind like wind-whipped water", "Desasosiego mental como agua agitada por el viento"),
        rasaPali: "Anavaṭṭhāna-rasa", rasa: L("Instabilidade vacilante como bandeira ao vento", "Unsteadiness like a banner flapping in wind", "Inestabilidad como estandarte al viento"),
        paccPali: "Bhamana · Akusala", pacc: L("Turbulência dispersiva", "Turbulent distraction", "Turbulencia dispersiva"),
        padPali: "Cittavūpasame ayoniso", pad: L("Atenção imprópria à inquietação (nos 12 akusala cittas)", "Unwise attention to mental disquiet (in 12 akusala cittas)", "Atención impropia al desasosiego (en 12 akusala cittas)"),
        exclusive: SOBHANA_IDS,
    },
    {
        id: "ct_18", code: "CT-LB", paliName: "Lobha",
        gloss: L("Avidez", "Greed", "Avidez"), subgroup: "lobha_tika",
        lakkhanaPali: "Ārammaṇaggahaṇa · Lobha", lakkhana: L("Agarrar-se ao objeto como visgo de macaco", "Grasping an object like monkey-lime", "Aferrar el objeto como liga de cazador"),
        rasaPali: "Abhisaṅga-rasa", rasa: L("Aderir tenazmente como carne em panela quente", "Sticking fast like meat in a hot pan", "Adherirse como carne en sartén caliente"),
        paccPali: "Apariccāga · Lobhamūla", pacc: L("Não-renúncia", "Not letting go", "No soltar"),
        padPali: "Saṃyojaniya-assāda", pad: L("Ver gratificação em coisas atadoras (nos 8 lobhamūla)", "Seeing enjoyment in fettering things (8 greed-rooted cittas)", "Ver deleite en cosas atadoras (8 lobhamūla)"),
        exclusive: [...SOBHANA_IDS, "ct_21", "ct_22", "ct_23", "ct_24", "ct_27"],
    },
    {
        id: "ct_19", code: "CT-DT", paliName: "Diṭṭhi",
        gloss: L("Visão Incorreta", "Wrong View", "Visión Incorrecta"), subgroup: "lobha_tika",
        lakkhanaPali: "Ayoniso-abhinivesa", lakkhana: L("Interpretação dogmática distorcida da realidade", "Unwise dogmatic adherence", "Adhesión dogmática distorsionada"),
        rasaPali: "Parāmāsana-rasa", rasa: L("Presunção especulativa incorreta", "Preconception and misapprehension", "Presunción especulativa errónea"),
        paccPali: "Micchābhinivesa", pacc: L("Apego doutrinário equivocado", "Wrong interpretation", "Interpretación errónea"),
        padPali: "Ariyānaṃ adassanakāmatā", pad: L("Recusa em ouvir os Nobres (4 lobha diṭṭhigata-sampayutta; exclui māna)", "Unwillingness to see Noble Ones (4 view-associated cittas; excludes māna)", "Rechazo a los Nobles (4 lobha con visión; excluye māna)"),
        exclusive: [...SOBHANA_IDS, "ct_20", "ct_21", "ct_22", "ct_23", "ct_24", "ct_27"],
    },
    {
        id: "ct_20", code: "CT-MA", paliName: "Māna",
        gloss: L("Presunção", "Conceit", "Presunción"), subgroup: "lobha_tika",
        lakkhanaPali: "Uṇṇati · Diṭṭhivippayutta", lakkhana: L("Altivez autovalorativa ('sou superior/igual/inferior')", "Haughtiness and self-comparison", "Altivez comparativa"),
        rasaPali: "Sampaggaha-rasa", rasa: L(" Autoexaltação", "Self-exaltation", "Autoexaltación"),
        paccPali: "Ketukamyatā", pacc: L("Desejo de proeminência como estandarte", "Vainglory like a raised banner", "Vanagloria como estandarte"),
        padPali: "Diṭṭhivippayutta-lobha", pad: L("Avidez dissociada de visão (4 lobha sem diṭṭhi; jamais com diṭṭhi)", "Greed dissociated from view (never co-arises with diṭṭhi)", "Avidez disociada de visión (nunca con diṭṭhi)"),
        exclusive: [...SOBHANA_IDS, "ct_19", "ct_21", "ct_22", "ct_23", "ct_24", "ct_27"],
    },
    {
        id: "ct_21", code: "CT-DS", paliName: "Dosa",
        gloss: L("Aversão", "Aversion / Hatred", "Aversión"), subgroup: "dosa_catukka",
        lakkhanaPali: "Caṇḍikka · Dosamūla", lakkhana: L("Ferocidade hostil como serpente golpeada", "Fierceness like a struck venomous snake", "Ferocidad hostil como serpiente golpeada"),
        rasaPali: "Visappana-attadahanā", rasa: L("Espalhar veneno ou queimar o próprio suporte", "Spreading venom or burning its own support", "Quemar su propio soporte"),
        paccPali: "Dussana · Dosamūla", pacc: L("Ofensa e hostilidade", "Persecuting hostility", "Hostilidad"),
        padPali: "Āghātavatthu", pad: L("Motivo de irritação (exclusivo dos 2 dosamūla cittas)", "Ground for annoyance (exclusive to 2 aversion-rooted cittas)", "Motivo de irritación (exclusivo de 2 dosamūla)"),
        exclusive: [...SOBHANA_IDS, "ct_12", "ct_18", "ct_19", "ct_20", "ct_27"],
    },
    {
        id: "ct_22", code: "CT-IS", paliName: "Issā",
        gloss: L("Inveja", "Envy", "Envidia"), subgroup: "dosa_catukka",
        lakkhanaPali: "Parasampatti-usūyana", lakkhana: L("Ressentir-se do êxito e prosperidade alheios", "Jealousy at others' success", "Resentirse por el éxito ajeno"),
        rasaPali: "Tattha anabhirati", rasa: L("Insatisfação diante da boa fortuna de outrem", "Displeasure over others' fortune", "Desagrado ante la fortuna ajena"),
        paccPali: "Vimukhabhāva", pacc: L("Virar o rosto à prosperidade alheia", "Averting the face from others' gain", "Dar la espalda al bien ajeno"),
        padPali: "Parasampatti", pad: L("Prosperidade alheia (nos 2 dosamūla; disjunto de macchariya/kukkucca)", "Others' success (in 2 dosamūla; disjoint from macchariya/kukkucca)", "Éxito ajeno (en 2 dosamūla; disjunto de macchariya/kukkucca)"),
        exclusive: [...SOBHANA_IDS, "ct_12", "ct_18", "ct_19", "ct_20", "ct_23", "ct_24", "ct_27"],
    },
    {
        id: "ct_23", code: "CT-MC", paliName: "Macchariya",
        gloss: L("Avareza", "Avarice", "Avaricia"), subgroup: "dosa_catukka",
        lakkhanaPali: "Attasampatti-nigūhana", lakkhana: L("Ocultar as próprias posses recusando partilha", "Concealing one's own success or possessions", "Ocultar los propios bienes"),
        rasaPali: "Parehi sādhāraṇa-akkhama", rasa: L("Não suportar compartilhar o que é seu", "Not bearing to share with others", "No soportar compartir con otros"),
        paccPali: "Saṅkoca-katukañcukatā", pacc: L("Encolhimento mesquinho", "Shrinking stinginess", "Encogimiento mezquino"),
        padPali: "Attasampatti", pad: L("Posse própria (nos 2 dosamūla; disjunto de issā/kukkucca)", "Own possessions (in 2 dosamūla; disjoint from issā/kukkucca)", "Posesión propia (en 2 dosamūla; disjunto de issā/kukkucca)"),
        exclusive: [...SOBHANA_IDS, "ct_12", "ct_18", "ct_19", "ct_20", "ct_22", "ct_24", "ct_27"],
    },
    {
        id: "ct_24", code: "CT-KK", paliName: "Kukkucca",
        gloss: L("Remorso", "Remorse / Worry", "Remordimiento"), subgroup: "dosa_catukka",
        lakkhanaPali: "Pacchānutāpa · Dosamūla", lakkhana: L("Arrependimento aflito pelo mal feito e bem omitido", "Subsequent regret over commissions and omissions", "Pesar ulterior por lo hecho u omitido"),
        rasaPali: "Katākata-anusocana", rasa: L("Lamentar faltas passadas", "Sorrowing over past deeds and omissions", "Lamentar faltas pasadas"),
        paccPali: "Vippaṭisāra", pacc: L("Dor de consciência", "Remorse", "Tormento de conciencia"),
        padPali: "Katākata", pad: L("O feito e o não-feito (nos 2 dosamūla; disjunto de issā/macchariya)", "Done and undone deeds (in 2 dosamūla; disjoint from issā/macchariya)", "Lo hecho y no hecho (en 2 dosamūla; disjunto de issā/macchariya)"),
        exclusive: [...SOBHANA_IDS, "ct_12", "ct_18", "ct_19", "ct_20", "ct_22", "ct_23", "ct_27"],
    },
    {
        id: "ct_25", code: "CT-TH", paliName: "Thīna",
        gloss: L("Torpor do Citta", "Sloth", "embotamiento"), subgroup: "thina_middha",
        lakkhanaPali: "Anussāha · Sasaṅkhārika", lakkhana: L("Falta de ímpeto e rigidez inerte da consciência", "Lack of driving force in citta", "Falta de impulso en el citta"),
        rasaPali: "Vīriya-vinodana", rasa: L("Remover o vigor mental", "Removing mental energy", "Disipar el vigor mental"),
        paccPali: "Saṃsīdana", pacc: L("Abatimento da consciência", "Sinking of consciousness", "Hundimiento de la conciencia"),
        padPali: "Arati-vijambhikādi", pad: L("Atenção imprópria ao tédio (nos 5 akusala sasaṅkhārika)", "Unwise attention to boredom (in 5 prompted unwholesome cittas)", "Atención impropia al tedio (en 5 akusala instigados)"),
        exclusive: [...SOBHANA_IDS, "ct_27"],
    },
    {
        id: "ct_26", code: "CT-MD", paliName: "Middha",
        gloss: L("Langor dos Cetasikas", "Torpor", "Sopor"), subgroup: "thina_middha",
        lakkhanaPali: "Akammaññatā · Cetasika", lakkhana: L("Inaptidão pesada dos cetasikas (não é rūpa!)", "Unwieldiness of mental factors (strictly cetasika, not rūpa)", "Inaptitud pesada de los cetasikas (no es rūpa)"),
        rasaPali: "Onahana-rasa", rasa: L("Envolver e oprimir o corpo mental", "Smothering and enclosing the mental body", "Envolver y oprimir los cetasikas"),
        paccPali: "Līnatā-pacalāyikā", pacc: L("Inércia sonolenta", "Drooping sluggishness", "Inercia somnolienta"),
        padPali: "Arati-tandī", pad: L("Indolência (nos 5 akusala sasaṅkhārika, junto de thīna)", "Laziness (in 5 prompted unwholesome cittas alongside thīna)", "Indolencia (en 5 akusala instigados junto a thīna)"),
        exclusive: [...SOBHANA_IDS, "ct_27"],
    },
    {
        id: "ct_27", code: "CT-VK", paliName: "Vicikicchā",
        gloss: L("Dúvida Perplexa", "Skeptical Doubt", "Duda Escéptica"), subgroup: "vicikiccha",
        lakkhanaPali: "Saṃsaya · Mohamūla-1", lakkhana: L("Vacilação perplexa acerca do Mestre, Dhamma e condicionalidade", "Perplexed wavering regarding Teacher, Dhamma, and causality", "Vacilación perpleja sobre el Maestro y el Dhamma"),
        rasaPali: "Kampana-rasa", rasa: L("Oscilar sem firmar decisão", "Wavering without settling", "Oscilar sin decidir"),
        paccPali: "Anicchaya-anekamsaggāha", pacc: L("Indecisão bifurcada", "Indecision and taking multiple sides", "Indecisión"),
        padPali: "Vicikicchāṭṭhāne ayoniso", pad: L("Atenção imprópria (exclusivo do 1º mohamūla; exclui adhimokkha/chanda)", "Unwise attention (solely in 1st mohamūla; excludes decision/chanda)", "Exclusivo del 1º mohamūla; excluye decisión y chanda"),
        exclusive: [...SOBHANA_IDS, "ct_10", "ct_12", "ct_13", "ct_18", "ct_19", "ct_20", "ct_21", "ct_22", "ct_23", "ct_24", "ct_25", "ct_26"],
    },
    {
        id: "ct_28", code: "CT-SD", paliName: "Saddhā",
        gloss: L("Confiança Serena", "Confidence / Faith", "Confianza"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Saddahana · Sobhana", lakkhana: L("Depositar confiança lúcida nas Joias e na lei de kamma", "Placing lucid confidence in the Triple Gem and kamma", "Depositar confianza lúcida en la Triple Joya"),
        rasaPali: "Pasādana-pakkhandana", rasa: L("Clarificar a mente como a gema purificadora das águas", "Clarifying the mind like the water-clearing gem", "Clarificar la mente como gema que limpia el agua"),
        paccPali: "Akālussiya", pacc: L("Ausência de turbidez e hesitação", "Non-fogginess and resolution", "Ausencia de turbidez"),
        padPali: "Saddheyya-vatthu", pad: L("Objeto digno de confiança (nos 59 sobhana cittas)", "Object worthy of confidence (across all 59 beautiful cittas)", "Objeto digno de confianza (en los 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_29", code: "CT-ST", paliName: "Sati",
        gloss: L("Atenção Plena", "Mindfulness", "Atención Plena"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Apilāpana · Sobhana", lakkhana: L("Mergulhar no objeto sem flutuar superficialmente", "Not wobbling on the surface; sinking into the object", "Sumergirse en el objeto sin flotar"),
        rasaPali: "Asammosa-rasa", rasa: L("Não perder o objeto de vista", "Non-forgetfulness", "No olvido del objeto"),
        paccPali: "Ārakkha-abhimukha", pacc: L("Vigilância protetora como porteiro da cidade", "Guarding vigilance like a city gatekeeper", "Vigilancia protectora"),
        padPali: "Thirasaññā-satipaṭṭhāna", pad: L("Percepção firme ou 4 fundamentos (nos 59 sobhana cittas)", "Strong perception or 4 satipaṭṭhānas (in 59 sobhana cittas)", "Percepción firme (en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_30", code: "CT-HR", paliName: "Hiri",
        gloss: L("Pudor Moral", "Moral Shame", "Vergüenza Moral"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Pāpajigucchana · Sobhana", lakkhana: L("Repulsa íntima pelo mal como diante de imundície", "Conscientious disgust at evil deeds", "Repugnancia íntima ante el mal"),
        rasaPali: "Pāpānaṃ akaraṇa", rasa: L("Abster-se do mal por dignidade própria", "Not doing evil out of self-dignity", "No hacer el mal por dignidad propia"),
        paccPali: "Saṅkoca · Lokapāla", pacc: L("Recuo digno diante da transgressão", "Shrinking back from transgression", "Retraimiento digno ante la falta"),
        padPali: "Attagārava", pad: L("Autorrespeito (guardião interno nos 59 sobhana cittas)", "Self-respect (inner guardian in 59 beautiful cittas)", "Autorrespeto (en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_31", code: "CT-OT", paliName: "Ottappa",
        gloss: L("Temor Moral", "Moral Dread", "Temor Moral"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Pāputtāsa · Sobhana", lakkhana: L("Receio lúcido do mal como diante de ferro em brasa", "Lucid dread of evil consequences", "Temor lúcido ante las consecuencias del mal"),
        rasaPali: "Aparādhe bhaya", rasa: L("Evitar faltas por respeito à ordem moral", "Refraining from faults out of moral dread", "Evitar faltas por respeto moral"),
        paccPali: "Pāpato saṅkoca", pacc: L("Recuo prudente perante a culpa", "Prudent recoil from blame", "Retraimiento prudente"),
        padPali: "Paragārava", pad: L("Respeito ao próximo (guardião externo nos 59 sobhana cittas)", "Respect for others (outer guardian in 59 beautiful cittas)", "Respeto a los demás (en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_32", code: "CT-AL", paliName: "Alobha",
        gloss: L("Não-Avidez", "Non-Greed", "No-Avidez"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Alaggabhāva · Hetu", lakkhana: L("Desapego da mente como gota d'água na folha de lótus", "Non-adherence like a water drop on a lotus leaf", "Desapego como gota sobre hoja de loto"),
        rasaPali: "Apariggaha-rasa", rasa: L("Não tomar posse egoísta", "Not appropriating or clinging", "No apropiarse"),
        paccPali: "Anallīnabhāva", pacc: L("Desprendimento generoso", "Detachment and generosity", "Desprendimiento"),
        padPali: "Yoniso-manasikāra", pad: L("Atenção sábia (raiz bela presente nos 59 sobhana cittas)", "Wise attention (beautiful root in all 59 sobhana cittas)", "Atención sabia (raíz bella en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_33", code: "CT-AS", paliName: "Adosa",
        gloss: L("Não-Aversão", "Non-Aversion", "No-Aversión"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Acaṇḍikka · Hetu", lakkhana: L("Suavidade benévola isenta de aspereza, como amigo cordial", "Lack of ferocity or opposing harshness, like an agreeable friend", "Ausencia de aspereza, como amigo benévolo"),
        rasaPali: "Āghāta-vinaya", rasa: L("Remover ressentimento e febre mental como pasta de sândalo", "Removing annoyance and fever like sandalwood paste", "Disipar irritación como sándalo"),
        paccPali: "Sommabhāva", pacc: L("Brandura apaziguada", "Agreeable gentleness", "Apacibilidad"),
        padPali: "Yoniso-manasikāra", pad: L("Atenção sábia (base da benevolência mettā nos 59 sobhana cittas)", "Wise attention (root of loving-kindness in 59 sobhana cittas)", "Atención sabia (base de mettā en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_34", code: "CT-TM", paliName: "Tatramajjhattatā",
        gloss: L("Equilíbrio Imparcial", "Neutrality of Mind", "Equilibrio Imparcial"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Samavāhita · Sobhana", lakkhana: L("Conduzir equilibradamente consciência e fatores co-nascidos", "Conveying citta and cetasikas evenly", "Conducir equilibradamente los co-emergentes"),
        rasaPali: "Ūnādhikatā-nivāraṇa", rasa: L("Impedir deficiência e excesso", "Preventing deficiency and excess", "Impedir deficiencia y exceso"),
        paccPali: "Majjhattabhāva", pacc: L("Imparcialidade como cocheiro diante de cavalos parelhos", "Impartiality like a charioteer watching even horses", "Imparcialidad ecuánime"),
        padPali: "Sahajāta-sobhana", pad: L("Estados belos co-nascidos (nos 59 sobhana cittas)", "Co-arisen beautiful states (in 59 sobhana cittas)", "Estados bellos co-nacidos (en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_35", code: "CT-KP", paliName: "Kāyapassaddhi",
        gloss: L("Tranquilidade dos Fatores", "Tranquillity of Mental Body", "Tranquilidad de los Factores"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Kāyadaratha-vūpasama", lakkhana: L("Apaziguamento da inquietação dos cetasikas associados", "Quieting disturbance of the cetasika group", "Apaciguamiento del grupo de cetasikas"),
        rasaPali: "Daratha-nimmaddana", rasa: L("Dissipar a febre dos cetasikas", "Crushing restlessness of mental factors", "Disipar la inquietud de los cetasikas"),
        paccPali: "Aparipphandana-sītibhāva", pacc: L("Frescor sereno dos fatores", "Coolness and steadiness of factors", "Frescura serena de los factores"),
        padPali: "Cetasika-kāya", pad: L("Corpo de cetasikas belos (nos 59 sobhana cittas)", "Beautiful cetasika group (in 59 sobhana cittas)", "Grupo de cetasikas bellos (en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_36", code: "CT-CP", paliName: "Cittapassaddhi",
        gloss: L("Tranquilidade da Consciência", "Tranquillity of Consciousness", "Tranquilidad de la Conciencia"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Cittadaratha-vūpasama", lakkhana: L("Apaziguamento da agitação na própria consciência", "Quieting disturbance in consciousness itself", "Apaciguamiento de la conciencia"),
        rasaPali: "Cittadaratha-viddhaṃsana", rasa: L("Eliminar o desassossego do citta", "Dispelling disquiet of citta", "Eliminar el desasosiego del citta"),
        paccPali: "Cittassa aparipphandana", pacc: L("Serenidade inabalável da consciência", "Unwavering calm of consciousness", "Serenidad estable de la conciencia"),
        padPali: "Sobhana-citta", pad: L("Consciência bela associada (nos 59 sobhana cittas)", "Associated beautiful consciousness (in 59 sobhana cittas)", "Conciencia bella asociada (en 59 sobhana cittas)"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_37", code: "CT-KL", paliName: "Kāyalahutā",
        gloss: L("Leveza dos Fatores", "Lightness of Mental Body", "Ligereza de los Factores"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Kāyagarubhāva-vūpasama", lakkhana: L("Supressão do peso nos cetasikas associados", "Subsidence of heaviness in mental factors", "Supresión de pesadez en los cetasikas"),
        rasaPali: "Garubhāva-nimmaddana", rasa: L("Superar a inércia como quem depõe um fardo", "Crushing heaviness of mental factors", "Superar la pesadez de los factores"),
        paccPali: "Adandhatā", pacc: L("Agilidade não-arrastada dos fatores", "Non-sluggishness of factors", "Agilidad de los factores"),
        padPali: "Cetasika-kāya", pad: L("Fatores belos co-emergentes (nos 59 sobhana cittas)", "Co-arisen beautiful factors (in 59 sobhana cittas)", "Factores bellos co-emergentes"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_38", code: "CT-CL", paliName: "Cittalahutā",
        gloss: L("Leveza da Consciência", "Lightness of Consciousness", "Ligereza de la Conciencia"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Cittagarubhāva-vūpasama", lakkhana: L("Supressão do peso na consciência", "Subsidence of heaviness in consciousness", "Supresión de pesadez en la conciencia"),
        rasaPali: "Cittagarutā-vinodana", rasa: L("Remover a lentidão do citta", "Removing sluggishness of citta", "Remover la pesadez del citta"),
        paccPali: "Lahu-parivattitā", pacc: L("Prontidão ágil da consciência", "Buoyant alertness of consciousness", "Prontitud ágil de la conciencia"),
        padPali: "Sobhana-citta", pad: L("Consciência bela associada (nos 59 sobhana cittas)", "Associated beautiful consciousness", "Conciencia bella asociada"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_39", code: "CT-KM", paliName: "Kāyamudutā",
        gloss: L("Maleabilidade dos Fatores", "Malleability of Mental Body", "Maleabilidad de los Factores"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Kāyathaddha-vūpasama", lakkhana: L("Dissolução da rigidez nos cetasikas", "Subsidence of rigidity in mental factors", "Disolución de rigidez en los cetasikas"),
        rasaPali: "Thaddhabhāva-nimmaddana", rasa: L("Amaciar a resistência como couro bem curtido", "Crushing stiffness like well-tanned leather", "Suavizar la rigidez mental"),
        paccPali: "appaṭighāta", pacc: L("Não-resistência dócil dos fatores", "Non-resistance of factors", "Docilidad sin resistencia"),
        padPali: "Cetasika-kāya", pad: L("Fatores belos co-emergentes (nos 59 sobhana cittas)", "Co-arisen beautiful factors", "Factores bellos co-emergentes"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_40", code: "CT-CM", paliName: "Cittamudutā",
        gloss: L("Maleabilidade da Consciência", "Malleability of Consciousness", "Maleabilidad de la Conciencia"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Cittathaddha-vūpasama", lakkhana: L("Dissolução da rigidez na consciência", "Subsidence of rigidity in consciousness", "Disolución de rigidez en la conciencia"),
        rasaPali: "Cittathaddha-vinodana", rasa: L("Remover a dureza obstinada do citta", "Eliminating stiffness of citta", "Eliminar la rigidez del citta"),
        paccPali: "Cittassa appaṭighāta", pacc: L("Plasticidade receptiva da consciência", "Pliancy of consciousness", "Plasticidad receptiva del citta"),
        padPali: "Sobhana-citta", pad: L("Consciência bela associada (nos 59 sobhana cittas)", "Associated beautiful consciousness", "Conciencia bella asociada"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_41", code: "CT-KW", paliName: "Kāyakammaññatā",
        gloss: L("Aptidão dos Fatores", "Wieldiness of Mental Body", "Aptitud de los Factores"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Kāya-akammañña-vūpasama", lakkhana: L("Prontidão operante dos cetasikas para obras kusala", "Subsidence of unwieldiness in mental factors", "Prontitud operativa de los cetasikas"),
        rasaPali: "Akammaññatā-nimmaddana", rasa: L("Purificar a inaptidão como ouro refinado ao fogo", "Refining unwieldiness like pure refined gold", "Purificar la inaptitud como oro refinado"),
        paccPali: "Ārammaṇakaraṇa-sampatti", pacc: L("Êxito em aplicar os fatores ao objeto", "Success in making an object", "Éxito en aplicar los factores al objeto"),
        padPali: "Cetasika-kāya", pad: L("Fatores belos co-emergentes (nos 59 sobhana cittas)", "Co-arisen beautiful factors", "Factores bellos co-emergentes"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_42", code: "CT-CW", paliName: "Cittakammaññatā",
        gloss: L("Aptidão da Consciência", "Wieldiness of Consciousness", "Aptitud de la Conciencia"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Citta-akammañña-vūpasama", lakkhana: L("Prontidão operante da consciência", "Subsidence of unwieldiness in consciousness", "Prontitud operativa de la conciencia"),
        rasaPali: "Cittākammañña-vinodana", rasa: L("Tornar o citta apto a qualquer cultivo nobre", "Making citta workable for noble cultivation", "Hacer apto el citta"),
        paccPali: "Cittassa vidheyyatā", pacc: L("Maneabilidade confiável do citta", "Workable responsiveness of citta", "Manejabilidad del citta"),
        padPali: "Sobhana-citta", pad: L("Consciência bela associada (nos 59 sobhana cittas)", "Associated beautiful consciousness", "Conciencia bella asociada"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_43", code: "CT-KG", paliName: "Kāyapāguññatā",
        gloss: L("Proficiência dos Fatores", "Proficiency of Mental Body", "Competencia de los Factores"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Kāya-ārogya · Sobhana", lakkhana: L("Saúde e destreza consumada dos cetasikas", "Healthiness and competence of mental factors", "Salud y destreza de los cetasikas"),
        rasaPali: "Kāyagelañña-nimmaddana", rasa: L("Superar a enfermidade espiritual dos fatores", "Crushing spiritual sickness of factors", "Superar la dolencia de los factores"),
        paccPali: "Nirādīnavatā", pacc: L("Ausência de defeito nos fatores", "Absence of disability in factors", "Ausencia de defecto en los factores"),
        padPali: "Cetasika-kāya", pad: L("Fatores belos co-emergentes (nos 59 sobhana cittas)", "Co-arisen beautiful factors", "Factores bellos co-emergentes"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_44", code: "CT-CG", paliName: "Cittapāguññatā",
        gloss: L("Proficiência da Consciência", "Proficiency of Consciousness", "Competencia de la Conciencia"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Citta-ārogya · Sobhana", lakkhana: L("Saúde e maestria luminosa da consciência", "Healthiness and mastery of consciousness", "Salud y maestría de la conciencia"),
        rasaPali: "Cittagelañña-vinodana", rasa: L("Eliminar a debilidade do citta", "Eliminating spiritual illness of citta", "Eliminar la debilidad del citta"),
        paccPali: "Cittassa nirādīnavatā", pacc: L("Integridade sã da consciência", "Wholesome competence of consciousness", "Integridad sana de la conciencia"),
        padPali: "Sobhana-citta", pad: L("Consciência bela associada (nos 59 sobhana cittas)", "Associated beautiful consciousness", "Conciencia bella asociada"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_45", code: "CT-KU", paliName: "Kāyujukatā",
        gloss: L("Retidão dos Fatores", "Rectitude of Mental Body", "Rectitud de los Factores"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Kāya-ajjava · Sobhana", lakkhana: L("Integridade reta dos cetasikas sem tortuosidade", "Straightness of mental factors without crookedness", "Rectitud de los cetasikas sin doblez"),
        rasaPali: "Kuṭilabhāva-nimmaddana", rasa: L("Desfazer a dissimulação nos cetasikas", "Crushing crookedness of mental factors", "Deshacer la tortuosidad de los cetasikas"),
        paccPali: "Ajimhatā", pacc: L("Honestidade direta dos fatores", "Non-deceptiveness of factors", "Rectitud directa de los factores"),
        padPali: "Cetasika-kāya", pad: L("Fatores belos co-emergentes (nos 59 sobhana cittas)", "Co-arisen beautiful factors", "Factores bellos co-emergentes"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_46", code: "CT-CU", paliName: "Cittujukatā",
        gloss: L("Retidão da Consciência", "Rectitude of Consciousness", "Rectitud de la Conciencia"), subgroup: "sobhanasadharana",
        lakkhanaPali: "Citta-ajjava · Sobhana", lakkhana: L("Retidão sincera da própria consciência", "Straightness of consciousness itself", "Rectitud sincera de la conciencia"),
        rasaPali: "Cittakuṭila-vinodana", rasa: L("Eliminar toda sinuosidade enganosa do citta", "Eliminating crookedness of citta", "Eliminar toda doblez del citta"),
        paccPali: "Cittassa ajimhatā", pacc: L("Sinceridade vertical da consciência", "Uprightness of consciousness", "Rectitud vertical del citta"),
        padPali: "Sobhana-citta", pad: L("Consciência bela associada (nos 59 sobhana cittas)", "Associated beautiful consciousness", "Conciencia bella asociada"),
        exclusive: AKUSALA_IDS,
    },
    {
        id: "ct_47", code: "CT-SV", paliName: "Sammāvācā",
        gloss: L("Linguagem Correta", "Right Speech", "Lenguaje Correcto"), subgroup: "virati",
        lakkhanaPali: "Vacīduccarita-virati", lakkhana: L("Abstenção deliberada das 4 transgressões verbais", "Abstaining from the fourfold verbal misconduct", "Abstención de las 4 faltas verbales"),
        rasaPali: "Vacīduccarita-ārati", rasa: L("Afastar-se da fala falsa, maledicente, áspera e frívola", "Refraining from false, divisive, harsh, and idle speech", "Apartarse del habla errónea"),
        paccPali: "Akaraṇa · Virati", pacc: L("Não-cometimento verbal (ocasional em mahākusala; fixo em lokuttara)", "Verbal non-transgression (occasional in mahākusala; fixed in lokuttara)", "No transgresión verbal"),
        padPali: "Saddhā-hiri-ottappādi", pad: L("Fé, pudor e ocasião verbal (8 mahākusala + 8 lokuttara)", "Faith, shame, and verbal occasion (8 mahākusala + 8 lokuttara)", "Fe y pudor (8 mahākusala + 8 lokuttara)"),
        exclusive: [...AKUSALA_IDS, "ct_50", "ct_51"],
    },
    {
        id: "ct_48", code: "CT-SK", paliName: "Sammākammanta",
        gloss: L("Ação Correta", "Right Action", "Acción Correcta"), subgroup: "virati",
        lakkhanaPali: "Kāyaduccarita-virati", lakkhana: L("Abstenção deliberada das 3 transgressões corporais", "Abstaining from the threefold bodily misconduct", "Abstención de las 3 faltas corporales"),
        rasaPali: "Kāyaduccarita-ārati", rasa: L("Cessar de matar, tomar o não-dado e conduta sexual imprópria", "Refraining from killing, stealing, and sexual misconduct", "Abstenerse de mala conducta corporal"),
        paccPali: "Akaraṇa · Virati", pacc: L("Não-cometimento corporal", "Bodily non-transgression", "No transgresión corporal"),
        padPali: "Saddhā-hiri-ottappādi", pad: L("Fé, pudor e ocasião corporal (8 mahākusala + 8 lokuttara)", "Faith, shame, and bodily occasion (8 mahākusala + 8 lokuttara)", "Fe y pudor (8 mahākusala + 8 lokuttara)"),
        exclusive: [...AKUSALA_IDS, "ct_50", "ct_51"],
    },
    {
        id: "ct_49", code: "CT-SA", paliName: "Sammā-ājīva",
        gloss: L("Meio de Vida Correto", "Right Livelihood", "Medio de Vida Correcto"), subgroup: "virati",
        lakkhanaPali: "Micchājīva-virati", lakkhana: L("Abstenção de transgressões verbais/corporais ligadas ao sustento", "Abstaining from wrong livelihood", "Abstención de sustento incorrecto"),
        rasaPali: "Micchājīva-ārati", rasa: L("Purificar a obtenção de sustento", "Cleansing livelihood from deceit and harm", "Purificar el medio de vida"),
        paccPali: "Akaraṇa · Virati", pacc: L("Não-cometimento quanto ao meio de vida", "Non-transgression in livelihood", "No transgresión en el sustento"),
        padPali: "Saddhā-hiri-ottappādi", pad: L("Fé, pudor e sustento reto (8 mahākusala + 8 lokuttara)", "Faith, shame, and livelihood occasion (8 mahākusala + 8 lokuttara)", "Fe y pudor (8 mahākusala + 8 lokuttara)"),
        exclusive: [...AKUSALA_IDS, "ct_50", "ct_51"],
    },
    {
        id: "ct_50", code: "CT-KR", paliName: "Karuṇā",
        gloss: L("Compaixão", "Compassion", "Compasión"), subgroup: "appamanna",
        lakkhanaPali: "Paradukkha-apanayana", lakkhana: L("Aspiração de remover o sofrimento dos seres aflitos", "Devotion to removing the suffering of afflicted beings", "Aspiración de aliviar el sufrimiento ajeno"),
        rasaPali: "Paradukkha-asahanatā", rasa: L("Não suportar o sofrimento alheio", "Not bearing others' suffering", "No soportar el dolor ajeno"),
        paccPali: "Avihiṃsā · Appamaññā", pacc: L("Não-crueldade", "Non-cruelty", "No crueldad"),
        padPali: "Dukkhabhibhūta-satta", pad: L("Ver o desamparo dos seres sofredores (28 cittas; disjunto de muditā/virati)", "Seeing helplessness of suffering beings (28 cittas; disjoint from muditā/virati)", "Ver el desamparo de los seres (28 cittas; disjunto de muditā/virati)"),
        exclusive: [...AKUSALA_IDS, "ct_47", "ct_48", "ct_49", "ct_51"],
    },
    {
        id: "ct_51", code: "CT-MU", paliName: "Muditā",
        gloss: L("Alegria Altruísta", "Appreciative Joy", "Alegría Altruista"), subgroup: "appamanna",
        lakkhanaPali: "Parasampatti-pamodana", lakkhana: L("Regozijar-se sinceramente com a ventura dos seres", "Gladness over others' success and happiness", "Regocijo ante la dicha ajena"),
        rasaPali: "Anusūyana-rasa", rasa: L("Ausência de inveja perante a prosperidade alheia", "Being un-envious toward prosperous beings", "Ausencia de envidia"),
        paccPali: "Arati-vighāta", pacc: L("Eliminação da aversão ao bem-estar alheio", "Elimination of boredom and displeasure", "Eliminación del desagrado"),
        padPali: "Sukhita-satta-dassana", pad: L("Ver a prosperidade dos seres (28 cittas; disjunto de karuṇā/virati)", "Seeing beings' prosperity (28 cittas; disjoint from karuṇā/virati)", "Ver la prosperidad de los seres (28 cittas; disjunto de karuṇā/virati)"),
        exclusive: [...AKUSALA_IDS, "ct_47", "ct_48", "ct_49", "ct_50"],
    },
    {
        id: "ct_52", code: "CT-PN", paliName: "Paññindriya",
        gloss: L("Faculdade da Sabedoria", "Wisdom Faculty", "Facultad de Sabiduría"), subgroup: "pannindriya",
        lakkhanaPali: "Yathāsabhāva-paṭivedha", lakkhana: L("Penetração certeira na natureza própria das realidades, como flecha", "Penetrating the intrinsic nature of realities like a skilled archer's arrow", "Penetración certera en la naturaleza propia de las realidades"),
        rasaPali: "Mohandhakāra-vidhamana", rasa: L("Iluminar o objeto dissipando as trevas da delusão como lâmpada", "Illuminating the object by dispelling delusion's darkness like a lamp", "Iluminar el objeto disipando las tinieblas de la ilusión"),
        paccPali: "Asammoha · Amoha-hetu", pacc: L("Não-confusão perante o real", "Non-bewilderment", "No confusión"),
        padPali: "Samādhi-yonisomanasikāra", pad: L("Concentração e atenção sábia (nos 47 ñāṇasampayutta/jhāna/lokuttara cittas)", "Concentration & wise attention (in 47 wisdom-associated cittas)", "Concentración y atención sabia (en 47 cittas con sabiduría)"),
        exclusive: AKUSALA_IDS,
    },
];
function cetasikaMeta(sub) {
    switch (sub) {
        case "sabbacittasadharana":
            return { role: "cetasika_universal", divId: "annasamana", divLabel: DIV_ANNASAMANA, subId: sub, subLabel: SUB_SABBACITTA };
        case "pakinnaka":
            return { role: "cetasika_occasional", divId: "annasamana", divLabel: DIV_ANNASAMANA, subId: sub, subLabel: SUB_PAKINNAKA };
        case "akusala_universal":
            return { role: "cetasika_akusala", divId: "akusala_cet", divLabel: DIV_AKUSALA_CET, subId: sub, subLabel: SUB_AKUSALA_UNIV };
        case "lobha_tika":
            return { role: "cetasika_akusala", divId: "akusala_cet", divLabel: DIV_AKUSALA_CET, subId: sub, subLabel: SUB_LOBHA_TIKA };
        case "dosa_catukka":
            return { role: "cetasika_akusala", divId: "akusala_cet", divLabel: DIV_AKUSALA_CET, subId: sub, subLabel: SUB_DOSA_CATUKKA };
        case "thina_middha":
            return { role: "cetasika_akusala", divId: "akusala_cet", divLabel: DIV_AKUSALA_CET, subId: sub, subLabel: SUB_THINA_MIDDHA };
        case "vicikiccha":
            return { role: "cetasika_akusala", divId: "akusala_cet", divLabel: DIV_AKUSALA_CET, subId: sub, subLabel: SUB_VICIKICCHA };
        case "sobhanasadharana":
            return { role: "cetasika_sobhana", divId: "sobhana_cet", divLabel: DIV_SOBHANA_CET, subId: sub, subLabel: SUB_SOBHANA_UNIV };
        case "virati":
            return { role: "cetasika_sobhana", divId: "sobhana_cet", divLabel: DIV_SOBHANA_CET, subId: sub, subLabel: SUB_VIRATI };
        case "appamanna":
            return { role: "cetasika_sobhana", divId: "sobhana_cet", divLabel: DIV_SOBHANA_CET, subId: sub, subLabel: SUB_APPAMANNA };
        case "pannindriya":
            return { role: "cetasika_sobhana", divId: "sobhana_cet", divLabel: DIV_SOBHANA_CET, subId: sub, subLabel: SUB_PANNINDRIYA };
    }
}
export const CETASIKA_TILES_52 = CETASIKA_SEEDS.map((s) => {
    const m = cetasikaMeta(s.subgroup);
    return {
        id: s.id,
        code: s.code,
        chapterRef: 2,
        paliName: s.paliName,
        gloss: s.gloss,
        sabhavaLakkhana: s.lakkhana,
        hierarchy: {
            category: "cetasika",
            divisionId: m.divId,
            divisionLabel: m.divLabel,
            subgroupId: m.subId,
            subgroupLabel: m.subLabel,
        },
        edges: makeEdges(m.role, s.lakkhanaPali, s.lakkhana, s.rasaPali, s.rasa, s.paccPali, s.pacc, s.padPali, s.pad),
        profile: {
            kind: "cetasika",
            subgroup: s.subgroup,
            mutuallyExclusiveIds: s.exclusive ?? [],
        },
    };
});
const DIV_MAHABHUTA = L("Mahābhūta Rūpa (4 Grandes Elementos)", "Mahābhūta Rūpa (4 Great Elements)", "Mahābhūta Rūpa (4 Grandes Elementos)");
const DIV_UPADA_NIP = L("Upādā Nipphanna (14 Derivados Concretos)", "Upādā Nipphanna (14 Concrete Derived)", "Upādā Nipphanna (14 Derivados Concretos)");
const DIV_UPADA_ANIP = L("Upādā Anipphanna (10 Modalidades Derivadas)", "Upādā Anipphanna (10 Non-Concrete Modalities)", "Upādā Anipphanna (10 Modalidades Derivadas)");
const SUB_CATUMAHABHUTA = L("Catumahābhūta (Quaternário Elemental)", "Catumahābhūta (Elemental Quaternary)", "Catumahābhūta (Cuaternario Elemental)");
const SUB_PASADA = L("Pasāda Rūpa (5 Claridades Sensoriais)", "Pasāda Rūpa (5 Sensitive Clarities)", "Pasāda Rūpa (5 Claridades Sensoriales)");
const SUB_GOCARA = L("Gocara Rūpa (4 Campos Objetais)", "Gocara Rūpa (4 Objective Fields)", "Gocara Rūpa (4 Campos Objetales)");
const SUB_BHAVA = L("Bhāva Rūpa (2 Faculdades Sexuais)", "Bhāva Rūpa (2 Sex Faculties)", "Bhāva Rūpa (2 Facultades Sexuales)");
const SUB_HADAYA = L("Hadaya Rūpa (1 Base Cardíaca)", "Hadaya Rūpa (1 Heart-Base)", "Hadaya Rūpa (1 Base Cardíaca)");
const SUB_JIVITA_R = L("Jīvita Rūpa (1 Faculdade Vital Material)", "Jīvita Rūpa (1 Material Life Faculty)", "Jīvita Rūpa (1 Facultad Vital Material)");
const SUB_AHARA = L("Āhāra Rūpa (1 Essência Nutritiva)", "Āhāra Rūpa (1 Nutritive Essence)", "Āhāra Rūpa (1 Esencia Nutritiva)");
const SUB_PARICCHEDA = L("Pariccheda Rūpa (1 Delimitação Espacial)", "Pariccheda Rūpa (1 Space Delimitation)", "Pariccheda Rūpa (1 Delimitación Espacial)");
const SUB_VINNATTI = L("Viññatti Rūpa (2 Intimações)", "Viññatti Rūpa (2 Intimations)", "Viññatti Rūpa (2 Intimaciones)");
const SUB_VIKARA = L("Vikāra Rūpa (3 Plasticidades)", "Vikāra Rūpa (3 Pliancies)", "Vikāra Rūpa (3 Plasticidades)");
const SUB_LAKKHANA_R = L("Lakkhaṇa Rūpa (4 Fases Temporais)", "Lakkhaṇa Rūpa (4 Temporal Phases)", "Lakkhaṇa Rūpa (4 Fases Temporales)");
const PASADA_IDS = ["rp_05", "rp_06", "rp_07", "rp_08", "rp_09"];
const BHAVA_IDS = ["rp_14", "rp_15"];
const HADAYA_ID = "rp_16";
const KAMMA_DECADE_HEADS = [...PASADA_IDS, ...BHAVA_IDS, HADAYA_ID];
function othersOf(pool, selfId) {
    return pool.filter((x) => x !== selfId);
}
const RUPA_SEEDS = [
    {
        id: "rp_01", code: "RP-PT", paliName: "Pathavīdhātu", gloss: L("Elemento Terra (Solidez)", "Earth Element (Solidity)", "Elemento Tierra (Solidez)"),
        dependency: "mahabhuta", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "catumahabhuta", subLabel: SUB_CATUMAHABHUTA,
        lakPali: "Kakkhaḷatta · Bhūta", lak: L("Dureza e solidez de suporte", "Hardness and solidity", "Dureza y solidez"),
        rasaPali: "Patiṭṭhāna-rasa", rasa: L("Servir de fundação aos co-residentes do kalāpa", "Acting as foundation for co-resident rūpas", "Servir de cimiento en el kalāpa"),
        paccPali: "Sampaṭicchana · Kalāpa", pacc: L("Receber e sustentar os demais constituintes", "Receiving and upholding co-arisen rūpas", "Sostener los constituyentes co-nacidos"),
        padPali: "Itara-tibhūta", pad: L("Os outros 3 grandes elementos em mútua dependência", "The other three great elements", "Los otros tres grandes elementos"),
    },
    {
        id: "rp_02", code: "RP-AP", paliName: "Āpodhātu", gloss: L("Elemento Água (Coesão)", "Water Element (Cohesion)", "Elemento Agua (Cohesión)"),
        dependency: "mahabhuta", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "catumahabhuta", subLabel: SUB_CATUMAHABHUTA,
        lakPali: "Paggharaṇa · Bhūta", lak: L("Fluidez e coesão (sutil; cognoscível só pela porta mental)", "Fluidity and cohesion (subtle; mind-door cognizable)", "Fluidez y cohesión (sutil)"),
        rasaPali: "Brūhana-rasa", rasa: L("Intensificar e aglutinar o grupamento material", "Intensifying and binding the material cluster", "Intensificar y aglutinar el kalāpa"),
        paccPali: "Saṅgaha · Kalāpa", pacc: L("Manter unidos os constituintes materiais", "Holding co-arisen material realities together", "Mantener unidos los constituyentes materiales"),
        padPali: "Itara-tibhūta", pad: L("Os outros 3 grandes elementos", "The other three great elements", "Los otros tres grandes elementos"),
    },
    {
        id: "rp_03", code: "RP-TJ", paliName: "Tejodhātu", gloss: L("Elemento Fogo (Temperatura)", "Fire Element (Temperature)", "Elemento Fuego (Temperatura)"),
        dependency: "mahabhuta", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "catumahabhuta", subLabel: SUB_CATUMAHABHUTA,
        lakPali: "Uṇhatta · Bhūta", lak: L("Calor e frio (maturação térmica)", "Heat and cold (thermal maturation)", "Calor y frío (maduración térmica)"),
        rasaPali: "Paripācana-rasa", rasa: L("Amadurecer e temperar o grupamento material", "Maturing and ripening co-resident rūpas", "Madurar el agrupamiento material"),
        paccPali: "Maddavānuppadāna", pacc: L("Conferir flexibilidade térmica", "Bestowing softness", "Otorgar suavidad térmica"),
        padPali: "Itara-tibhūta", pad: L("Os outros 3 grandes elementos", "The other three great elements", "Los otros tres grandes elementos"),
    },
    {
        id: "rp_04", code: "RP-VY", paliName: "Vāyodhātu", gloss: L("Elemento Ar (Distensão)", "Air Element (Distension)", "Elemento Aire (Distensión)"),
        dependency: "mahabhuta", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "catumahabhuta", subLabel: SUB_CATUMAHABHUTA,
        lakPali: "Vitthambhana · Bhūta", lak: L("Distensão e pressão motriz", "Distension and pressure", "Distensión y presión motriz"),
        rasaPali: "Samudīraṇa-rasa", rasa: L("Impulsionar deslocamento no contínuo material", "Causing motion in the material continuum", "Causar desplazamiento material"),
        paccPali: "Abhinīhāra · Kalāpa", pacc: L("Condução cinética", "Conveying movement", "Conducción cinética"),
        padPali: "Itara-tibhūta", pad: L("Os outros 3 grandes elementos", "The other three great elements", "Los otros tres grandes elementos"),
    },
    {
        id: "rp_05", code: "RP-CK", paliName: "Cakkhupasāda", gloss: L("Claridade Sensível Visual", "Eye-Sensitivity", "Claridad Sensible Visual"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "pasada", subId: "pasada", subLabel: SUB_PASADA,
        lakPali: "Rūpābhighātāraha-bhūtappasāda", lak: L("Transparência dos elementos nascida de kamma apta ao impacto da cor", "Kamma-born elemental sensitivity ready for visible impact", "Sensibilidad elemental apta al impacto del color"),
        rasaPali: "Rūpesu āviñchana", rasa: L("Atrair a atenção visual para o visível", "Drawing consciousness toward visible objects", "Atraer hacia objetos visibles"),
        paccPali: "Cakkhuviññāṇa-ādhāra", pacc: L("Servir de base física à consciência visual", "Physical base of eye-consciousness", "Base física de la conciencia visual"),
        padPali: "Daṭṭhukāmatā-kamma-bhūta", pad: L("4 Mahābhūtas nascidos de kamma na década ocular (exclui outros pasādas/bhāva/hadaya)", "4 kamma-born elements in eye-decade (disjoint from other decade heads)", "4 elementos en la década ocular"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_05"),
    },
    {
        id: "rp_06", code: "RP-ST", paliName: "Sotapasāda", gloss: L("Claridade Sensível Auditiva", "Ear-Sensitivity", "Claridad Sensible Auditiva"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "pasada", subId: "pasada", subLabel: SUB_PASADA,
        lakPali: "Saddābhighātāraha-pasāda", lak: L("Transparência elemental apta ao impacto do som", "Kamma-born elemental sensitivity ready for sound impact", "Sensibilidad elemental apta al impacto del sonido"),
        rasaPali: "Saddesu āviñchana", rasa: L("Orientar para o som audível", "Drawing consciousness toward sounds", "Atraer hacia los sonidos"),
        paccPali: "Sotaviññāṇa-ādhāra", pacc: L("Base física da consciência auditiva", "Physical base of ear-consciousness", "Base física de la conciencia auditiva"),
        padPali: "Sotukāmatā-kamma-bhūta", pad: L("4 Mahābhūtas nascidos de kamma na década auditiva", "4 kamma-born elements in ear-decade", "4 elementos en la década auditiva"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_06"),
    },
    {
        id: "rp_07", code: "RP-GH", paliName: "Ghānapasāda", gloss: L("Claridade Sensível Olfativa", "Nose-Sensitivity", "Claridad Sensible Olfativa"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "pasada", subId: "pasada", subLabel: SUB_PASADA,
        lakPali: "Gandhābhighātāraha-pasāda", lak: L("Transparência elemental apta ao impacto do odor", "Kamma-born elemental sensitivity ready for odor impact", "Sensibilidad elemental apta al impacto del olor"),
        rasaPali: "Gandhesu āviñchana", rasa: L("Orientar para aromas", "Drawing consciousness toward odors", "Atraer hacia los olores"),
        paccPali: "Ghānaviññāṇa-ādhāra", pacc: L("Base física da consciência olfativa", "Physical base of nose-consciousness", "Base física de la conciencia olfativa"),
        padPali: "Ghāyitukāmatā-kamma-bhūta", pad: L("4 Mahābhūtas nascidos de kamma na década olfativa", "4 kamma-born elements in nose-decade", "4 elementos en la década olfativa"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_07"),
    },
    {
        id: "rp_08", code: "RP-JV", paliName: "Jivhāpasāda", gloss: L("Claridade Sensível Gustativa", "Tongue-Sensitivity", "Claridad Sensible Gustativa"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "pasada", subId: "pasada", subLabel: SUB_PASADA,
        lakPali: "Rasābhighātāraha-pasāda", lak: L("Transparência elemental apta ao impacto do sabor", "Kamma-born elemental sensitivity ready for taste impact", "Sensibilidad elemental apta al impacto del sabor"),
        rasaPali: "Rasesu āviñchana", rasa: L("Orientar para sabores", "Drawing consciousness toward flavors", "Atraer hacia los sabores"),
        paccPali: "Jivhāviññāṇa-ādhāra", pacc: L("Base física da consciência gustativa", "Physical base of tongue-consciousness", "Base física de la conciencia gustativa"),
        padPali: "Sāyitukāmatā-kamma-bhūta", pad: L("4 Mahābhūtas nascidos de kamma na década gustativa", "4 kamma-born elements in tongue-decade", "4 elementos en la década gustativa"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_08"),
    },
    {
        id: "rp_09", code: "RP-KY", paliName: "Kāyapasāda", gloss: L("Claridade Sensível Tátil", "Body-Sensitivity", "Claridad Sensible Táctil"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "pasada", subId: "pasada", subLabel: SUB_PASADA,
        lakPali: "Phoṭṭhabbābhighātāraha-pasāda", lak: L("Transparência elemental apta ao impacto tangível (terra, fogo, ar)", "Kamma-born elemental sensitivity ready for tangible impact", "Sensibilidad elemental apta al impacto tangible"),
        rasaPali: "Phoṭṭhabbesu āviñchana", rasa: L("Orientar para o tangível", "Drawing consciousness toward tangibles", "Atraer hacia lo tangible"),
        paccPali: "Kāyaviññāṇa-ādhāra", pacc: L("Base física da consciência tátil", "Physical base of body-consciousness", "Base física de la conciencia táctil"),
        padPali: "Phusitukāmatā-kamma-bhūta", pad: L("4 Mahābhūtas nascidos de kamma na década corporal", "4 kamma-born elements in body-decade", "4 elementos en la década corporal"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_09"),
    },
    {
        id: "rp_10", code: "RP-VN", paliName: "Rūpārammaṇa (Vaṇṇa)", gloss: L("Cor / Forma Visível", "Visible Form / Color", "Color / Forma Visible"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "gocara", subLabel: SUB_GOCARA,
        lakPali: "Cakkhupaṭihanana · Avinibbhoga", lak: L("Impactar a sensibilidade ocular (presente em todo kalāpa)", "Impinging on eye-sensitivity (inseparable in every kalāpa)", "Impactar la sensibilidad ocular (en todo kalāpa)"),
        rasaPali: "Cakkhuviññāṇa-visayabhāva", rasa: L("Ser objeto da consciência visual", "Being the object of eye-consciousness", "Ser objeto de la conciencia visual"),
        paccPali: "Tasseva gocara · Kalāpa", pacc: L("Campo próprio da visão", "Resort of eye-consciousness", "Campo de la conciencia visual"),
        padPali: "Catumahābhūta", pad: L("Os 4 grandes elementos co-residentes", "The 4 co-resident great elements", "Los 4 grandes elementos"),
    },
    {
        id: "rp_11", code: "RP-SD", paliName: "Saddārammaṇa", gloss: L("Som", "Sound", "Sonido"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "sadda", subId: "gocara", subLabel: SUB_GOCARA,
        lakPali: "Sotapaṭihanana · Citta/Utu", lak: L("Impactar a sensibilidade auditiva", "Impinging on ear-sensitivity", "Impactar la sensibilidad auditiva"),
        rasaPali: "Sotaviññāṇa-visayabhāva", rasa: L("Ser objeto da consciência auditiva", "Being the object of ear-consciousness", "Ser objeto de la conciencia auditiva"),
        paccPali: "Sotaviññāṇa-gocara", pacc: L("Campo próprio da audição", "Resort of ear-consciousness", "Campo de la audición"),
        padPali: "Cittotuja-mahābhūta", pad: L("4 Mahābhūtas nascidos de mente ou temperatura (não em décadas de kamma)", "4 mind- or temperature-born great elements (not in kamma-born decades)", "4 elementos nacidos de mente o temperatura"),
        incompatible: [...KAMMA_DECADE_HEADS, "rp_17"],
    },
    {
        id: "rp_12", code: "RP-GN", paliName: "Gandhārammaṇa", gloss: L("Odor", "Odor", "Olor"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "gocara", subLabel: SUB_GOCARA,
        lakPali: "Ghānapaṭihanana · Avinibbhoga", lak: L("Impactar a sensibilidade olfativa (presente em todo kalāpa)", "Impinging on nose-sensitivity (inseparable in every kalāpa)", "Impactar la sensibilidad olfativa (en todo kalāpa)"),
        rasaPali: "Ghānaviññāṇa-visayabhāva", rasa: L("Ser objeto da consciência olfativa", "Being the object of nose-consciousness", "Ser objeto de la conciencia olfativa"),
        paccPali: "Ghānaviññāṇa-gocara", pacc: L("Campo próprio do olfato", "Resort of nose-consciousness", "Campo del olfato"),
        padPali: "Catumahābhūta", pad: L("Os 4 grandes elementos co-residentes", "The 4 co-resident great elements", "Los 4 grandes elementos"),
    },
    {
        id: "rp_13", code: "RP-RS", paliName: "Rasārammaṇa", gloss: L("Sabor", "Flavor / Taste", "Sabor"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "gocara", subLabel: SUB_GOCARA,
        lakPali: "Jivhāpaṭihanana · Avinibbhoga", lak: L("Impactar a sensibilidade gustativa (presente em todo kalāpa)", "Impinging on tongue-sensitivity (inseparable in every kalāpa)", "Impactar la sensibilidad gustativa (en todo kalāpa)"),
        rasaPali: "Jivhāviññāṇa-visayabhāva", rasa: L("Ser objeto da consciência gustativa", "Being the object of tongue-consciousness", "Ser objeto de la conciencia gustativa"),
        paccPali: "Jivhāviññāṇa-gocara", pacc: L("Campo próprio do paladar", "Resort of tongue-consciousness", "Campo del gusto"),
        padPali: "Catumahābhūta", pad: L("Os 4 grandes elementos co-residentes", "The 4 co-resident great elements", "Los 4 grandes elementos"),
    },
    {
        id: "rp_14", code: "RP-IT", paliName: "Itthibhāva", gloss: L("Faculdade da Feminilidade", "Femininity Faculty", "Facultad de Feminidad"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "bhava", subId: "bhava", subLabel: SUB_BHAVA,
        lakPali: "Itthibhāva-lakkhaṇa", lak: L("Estado material determinante da feminilidade", "Material state of femininity", "Estado material de feminidad"),
        rasaPali: "Itthīti pakāsana", rasa: L("Manifestar traços, porte e marca femininos", "Showing 'this is female'", "Manifestar los rasgos femeninos"),
        paccPali: "Itthiliṅgādi-kāraṇa", pacc: L("Condição da compleição feminina", "Reason for female features and deportment", "Condición de los rasgos femeninos"),
        padPali: "Kammaja-mahābhūta", pad: L("4 Mahābhūtas na década da feminilidade (exclui purisabhāva/pasādas/hadaya)", "4 kamma-born elements in femininity-decade", "4 elementos en la década femenina"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_14"),
    },
    {
        id: "rp_15", code: "RP-PR", paliName: "Purisabhāva", gloss: L("Faculdade da Masculinidade", "Masculinity Faculty", "Facultad de Masculinidad"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "bhava", subId: "bhava", subLabel: SUB_BHAVA,
        lakPali: "Purisabhāva-lakkhaṇa", lak: L("Estado material determinante da masculinidade", "Material state of masculinity", "Estado material de masculinidad"),
        rasaPali: "Purisoti pakāsana", rasa: L("Manifestar traços, porte e marca masculinos", "Showing 'this is male'", "Manifestar los rasgos masculinos"),
        paccPali: "Purisaliṅgādi-kāraṇa", pacc: L("Condição da compleição masculina", "Reason for male features and deportment", "Condición de los rasgos masculinos"),
        padPali: "Kammaja-mahābhūta", pad: L("4 Mahābhūtas na década da masculinidade (exclui itthibhāva/pasādas/hadaya)", "4 kamma-born elements in masculinity-decade", "4 elementos en la década masculina"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_15"),
    },
    {
        id: "rp_16", code: "RP-HD", paliName: "Hadayavatthu", gloss: L("Base Cardíaca", "Heart-Base", "Base Cardíaca"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "hadaya", subId: "hadaya", subLabel: SUB_HADAYA,
        lakPali: "Manodhātu-manoviññāṇa-nissaya", lak: L("Suporte material de manodhātu e manoviññāṇadhātu", "Material support for mind-element and mind-consciousness-element", "Soporte material del elemento mental"),
        rasaPali: "Tesaṃ ādhāraṇa", rasa: L("Sustentar fisicamente as consciências não-sensoriais nos planos com 5 agregados", "Subserving non-sensory cittas in five-aggregate planes", "Sostener físicamente conciencias no sensoriales"),
        paccPali: "Ubbahana · Vatthu-dasaka", pacc: L("Carregar o fluxo mental como suporte vatthu", "Carrying those mental elements", "Portar los elementos mentales"),
        padPali: "Kammaja-mahābhūta", pad: L("4 Mahābhūtas na década cardíaca (vatthu-dasaka)", "4 kamma-born elements in heart-decade", "4 elementos en la década cardíaca"),
        incompatible: othersOf(KAMMA_DECADE_HEADS, "rp_16"),
    },
    {
        id: "rp_17", code: "RP-JR", paliName: "Rūpajīvitindriya", gloss: L("Faculdade Vital Material", "Material Life Faculty", "Facultad Vital Material"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "jivita", subId: "jivita_r", subLabel: SUB_JIVITA_R,
        lakPali: "Sahajātarūpa-anupālana", lak: L("Preservar as realidades materiais co-nascidas de kamma", "Maintaining co-arisen kamma-born material realities", "Preservar las realidades materiales nacidas de kamma"),
        rasaPali: "Tesaṃ pavattana", rasa: L("Fazer durar os kalāpas nascidos de kamma até sua cessação", "Making kamma-born kalāpas occur", "Hacer transcurrir los kalāpas nacidos de kamma"),
        paccPali: "Ṭhapana · Kammaja", pacc: L("Estabelecimento vital de todo kalāpa nascido de kamma", "Establishing presence of kamma-born matter", "Establecimiento vital de materia kármica"),
        padPali: "Yapetabba-bhūta", pad: L("4 Mahābhūtas nascidos de kamma (compatível com qualquer década nascida de kamma)", "4 kamma-born great elements (present in every kamma-born kalāpa)", "4 grandes elementos nacidos de kamma"),
        incompatible: ["rp_11", "rp_19", "rp_20"],
    },
    {
        id: "rp_18", code: "RP-OJ", paliName: "Kabaḷīkārāhāra (Ojā)", gloss: L("Essência Nutritiva", "Nutritive Essence", "Esencia Nutritiva"),
        dependency: "upada", concreteness: "nipphanna", kalapaRole: "avinibbhoga_core", subId: "ahara", subLabel: SUB_AHARA,
        lakPali: "Ojā-lakkhaṇa · Avinibbhoga", lak: L("Vigor nutritivo presente em todo grupamento material", "Nutritive essence present in every material cluster", "Esencia nutritiva presente en todo kalāpa"),
        rasaPali: "Rūpāharaṇa", rasa: L("Nutrir e gerar novos octetos materiais", "Sustaining and producing nutritive-born matter", "Nutrir y sustentar la materia"),
        paccPali: "Kāya-upatthambhana", pacc: L("Fortalecimento do contínuo corpóreo", "Fortifying the bodily continuum", "Fortalecimiento corporal"),
        padPali: "Catumahābhūta", pad: L("Os 4 grandes elementos (8º membro inseparável do octeto puro)", "The 4 great elements (8th inseparable member of pure octad)", "Los 4 grandes elementos"),
    },
    {
        id: "rp_19", code: "RP-AK", paliName: "Ākāsadhātu", gloss: L("Elemento Espaço (Delimitação)", "Space Element (Delimitation)", "Elemento Espacio (Delimitación)"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "pariccheda", subId: "pariccheda", subLabel: SUB_PARICCHEDA,
        lakPali: "Rūpapariccheda · Anipphanna", lak: L("Delimitar as fronteiras entre um kalāpa e outro", "Delimiting boundaries between material kalāpas", "Delimitar fronteras entre kalāpas"),
        rasaPali: "Rūpapariyantappakāsana", rasa: L("Revelar as bordas dos grupamentos materiais", "Displaying the edges of material clusters", "Mostrar los bordes de los kalāpas"),
        paccPali: "Rūpamariyādā", pacc: L("Estado de não-fusão entre kalāpas contíguos", "Confines and untouchedness between clusters", "Confinamiento entre kalāpas"),
        padPali: "Paricchinna-rūpa", pad: L("Matéria delimitada (modalidade anipphanna)", "Delimited matter (non-concrete boundary)", "Materia delimitada"),
        incompatible: ["rp_17"],
    },
    {
        id: "rp_20", code: "RP-KV", paliName: "Kāyaviññatti", gloss: L("Intimação Corporal", "Bodily Intimation", "Intimación Corporal"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "vinnatti", subId: "vinnatti", subLabel: SUB_VINNATTI,
        lakPali: "Cittaja-vāyo-vikāra", lak: L("Modo particular do elemento ar nascido da mente que comunica intenção gestual", "Mode of mind-born air element communicating bodily intention", "Modo del aire nacido de la mente que comunica intención gestual"),
        rasaPali: "Adhippāyappakāsana", rasa: L("Exprimir o propósito mental pelo gesto", "Displaying intention through bodily posture", "Expresar intención mediante el gesto"),
        paccPali: "Kāyavipphandana-hetu", pacc: L("Causa da movimentação expressiva do corpo", "Cause of expressive bodily movement", "Causa del gesto expresivo"),
        padPali: "Cittasamutthāna-vāyodhātu", pad: L("Elemento ar nascido de citta (disjunto de vacīviññatti e das décadas nascidas de kamma)", "Mind-born air element (disjoint from vocal intimation & kamma-born decads)", "Elemento aire nacido de citta"),
        incompatible: [...KAMMA_DECADE_HEADS, "rp_17", "rp_21"],
    },
    {
        id: "rp_21", code: "RP-VV", paliName: "Vacīviññatti", gloss: L("Intimação Vocal", "Vocal Intimation", "Intimación Vocal"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "vinnatti", subId: "vinnatti", subLabel: SUB_VINNATTI,
        lakPali: "Cittaja-pathavī-vikāra", lak: L("Modo particular do elemento terra nascido da mente que articula a fala", "Mode of mind-born earth element articulating speech", "Modo de la tierra nacida de la mente que articula el habla"),
        rasaPali: "Vacī-adhippāyappakāsana", rasa: L("Exprimir o propósito mental pela emissão vocal", "Displaying intention through speech sound", "Expresar intención mediante la voz"),
        paccPali: "Vacīghosa-hetu", pacc: L("Causa da articulação sonora verbal", "Cause of verbal sound articulation", "Causa de la articulación verbal"),
        padPali: "Cittasamutthāna-pathavīdhātu", pad: L("Elemento terra nascido de citta (compatível com som; disjunto de kāyaviññatti)", "Mind-born earth element (compatible with sound; disjoint from kāyaviññatti)", "Elemento tierra nacido de citta"),
        incompatible: [...KAMMA_DECADE_HEADS, "rp_17", "rp_20"],
    },
    {
        id: "rp_22", code: "RP-RL", paliName: "Rūpassa Lahutā", gloss: L("Leveza da Matéria", "Lightness of Matter", "Ligereza de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "vikara", subId: "vikara", subLabel: SUB_VIKARA,
        lakPali: "Adandhatā · Vikāra", lak: L("Agilidade não-lenta da matéria nascida de mente, calor ou nutriente", "Non-sluggishness of mind-, temperature-, or nutriment-born matter", "Agilidad de la materia"),
        rasaPali: "Rūpagarubhāva-vinodana", rasa: L("Remover o peso inerte da matéria", "Removing heaviness of matter", "Remover la pesadez material"),
        paccPali: "Lahuparivattitā", pacc: L("Mutabilidade rápida e leve", "Light transformability", "Transformabilidad ligera"),
        padPali: "Lahu-rūpa", pad: L("Matéria leve (tríade vikāra sempre co-ocorre unida)", "Light matter (vikāra triad arises together)", "Materia ligera"),
        incompatible: [...KAMMA_DECADE_HEADS, "rp_17"],
    },
    {
        id: "rp_23", code: "RP-RM", paliName: "Rūpassa Mudutā", gloss: L("Maleabilidade da Matéria", "Malleability of Matter", "Maleabilidad de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "vikara", subId: "vikara", subLabel: SUB_VIKARA,
        lakPali: "Athaddhatā · Vikāra", lak: L("Flexibilidade não-rígida da matéria", "Non-rigidity of matter", "Flexibilidad de la materia"),
        rasaPali: "Rūpathaddhabhāva-vinodana", rasa: L("Remover a rigidez material", "Removing stiffness of matter", "Remover la rigidez material"),
        paccPali: "Sabba-kiriya-avirirodha", pacc: L("Não-oposição às ações corporais", "Non-opposition to bodily actions", "Docilidad corporal"),
        padPali: "Mudu-rūpa", pad: L("Matéria maleável (nascida de mente, temperatura ou alimento)", "Malleable matter", "Materia maleable"),
        incompatible: [...KAMMA_DECADE_HEADS, "rp_17"],
    },
    {
        id: "rp_24", code: "RP-RK", paliName: "Rūpassa Kammaññatā", gloss: L("Aptidão da Matéria", "Wieldiness of Matter", "Aptitud de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "vikara", subId: "vikara", subLabel: SUB_VIKARA,
        lakPali: "Sarīrakriyā-anukūla · Vikāra", lak: L("Maneabilidade favorável às atividades corporais", "Workableness favorable to bodily action", "Manejabilidad favorable a la acción corporal"),
        rasaPali: "Akammaññatā-vinodana", rasa: L("Remover a inaptidão física", "Removing physical unwieldiness", "Remover la inaptitud física"),
        paccPali: "Adubbala-bhāva", pacc: L("Ausência de debilidade material", "Non-weakness of matter", "Ausencia de debilidad material"),
        padPali: "Kammañña-rūpa", pad: L("Matéria apta (nascida de mente, temperatura ou alimento)", "Wieldy matter", "Materia apta"),
        incompatible: [...KAMMA_DECADE_HEADS, "rp_17"],
    },
    {
        id: "rp_25", code: "RP-UP", paliName: "Rūpassa Upacaya", gloss: L("Integração Inicial da Matéria", "Initial Integration of Matter", "Integración Inicial de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "lakkhana_birth", subId: "lakkhana_r", subLabel: SUB_LAKKHANA_R,
        lakPali: "Ācaya · Uppādakkhaṇa", lak: L("Surgimento inicial e acumulação formativa da matéria concreta", "Initial accumulation and genesis of concrete matter", "Surgimiento inicial de la materia concreta"),
        rasaPali: "Pubbantato ummujjāpana", rasa: L("Fazer emergir os constituintes materiais", "Making material realities emerge", "Hacer emergir la materia"),
        paccPali: "Niyyātana-paripuṇṇatā", pacc: L("Completude inaugural das bases", "Inaugural emergence", "Emergencia inaugural"),
        padPali: "Upacīyamāna-nipphannarūpa", pad: L("Matéria concreta no sub-instante de nascimento (exclui jaratā/aniccatā)", "Concrete matter at arising phase (disjoint from decay/dissolution)", "Materia concreta al surgir (excluye decadencia/disolución)"),
        incompatible: ["rp_27", "rp_28"],
    },
    {
        id: "rp_26", code: "RP-SN", paliName: "Rūpassa Santati", gloss: L("Continuidade da Matéria", "Continuity of Matter", "Continuidad de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "lakkhana_birth", subId: "lakkhana_r", subLabel: SUB_LAKKHANA_R,
        lakPali: "Pavatti · Uppādakkhaṇa", lak: L("Surgimento contínuo após a integração inicial", "Continued genesis of concrete matter in series", "Génesis continua en la serie material"),
        rasaPali: "Anuppabandhana", rasa: L("Encadear a série material sem hiato", "Linking the material continuum uninterruptedly", "Encadenar la serie material"),
        paccPali: "Anupaccheda", pacc: L("Não-interrupção do fluxo", "Non-interruption", "No interrupción"),
        padPali: "Anuppabandhaka-rūpa", pad: L("Matéria concreta no sub-instante de surgimento (exclui jaratā/aniccatā)", "Concrete matter at arising phase (disjoint from decay/dissolution)", "Materia concreta en surgimiento"),
        incompatible: ["rp_27", "rp_28"],
    },
    {
        id: "rp_27", code: "RP-JA", paliName: "Rūpassa Jaratā", gloss: L("Envelhecimento da Matéria", "Aging of Matter", "Envejecimiento de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "lakkhana_decay", subId: "lakkhana_r", subLabel: SUB_LAKKHANA_R,
        lakPali: "Rūpaparipāka · Ṭhitikkhaṇa", lak: L("Maturação da matéria concreta no sub-instante de duração", "Maturation of concrete matter during its presence phase", "Maduración de la materia en su fase de presencia"),
        rasaPali: "Upanayana-rasa", rasa: L("Conduzir rumo à dissolução", "Leading onward toward dissolution", "Conducir hacia la disolución"),
        paccPali: "Sabhāva-anapagame navabhāva-apagama", pacc: L("Perda de frescor sem perda da natureza própria, como arroz maduro", "Loss of newness without loss of intrinsic nature", "Pérdida de novedad sin perder su naturaleza propia"),
        padPali: "Paripaccamāna-rūpa", pad: L("Matéria em maturação (disjunto de upacaya/santati e aniccatā)", "Maturing concrete matter (disjoint from arising & dissolution phases)", "Materia en maduración"),
        incompatible: ["rp_25", "rp_26", "rp_28"],
    },
    {
        id: "rp_28", code: "RP-AN", paliName: "Rūpassa Aniccatā", gloss: L("Impermanência / Dissolução da Matéria", "Impermanence of Matter", "Impermanencia de la Materia"),
        dependency: "upada", concreteness: "anipphanna", kalapaRole: "lakkhana_decay", subId: "lakkhana_r", subLabel: SUB_LAKKHANA_R,
        lakPali: "Paribheda · Bhaṅgakkhaṇa", lak: L("Ruptura e cessação completa da matéria concreta", "Complete break-up of concrete matter at dissolution phase", "Disolución completa de la materia concreta"),
        rasaPali: "Saṃsīdana-rasa", rasa: L("Fazer submergir e cessar", "Making subside and vanish", "Hacer cesar"),
        paccPali: "Khayavaya", pacc: L("Destruição e desaparecimento momentâneo", "Destruction and fall", "Destrucción y caída"),
        padPali: "Paribhijjamāna-rūpa", pad: L("Matéria concreta no sub-instante de dissolução (disjunto de upacaya/santati/jaratā)", "Dissolving concrete matter (disjoint from arising & aging phases)", "Materia en disolución"),
        incompatible: ["rp_25", "rp_26", "rp_27"],
    },
];
export const RUPA_TILES_28 = RUPA_SEEDS.map((r) => {
    const role = r.dependency === "mahabhuta"
        ? "rupa_mahabhuta"
        : r.concreteness === "nipphanna"
            ? "rupa_upada_nipphanna"
            : "rupa_upada_anipphanna";
    const divId = r.dependency === "mahabhuta"
        ? "mahabhuta"
        : r.concreteness === "nipphanna"
            ? "upada_nipphanna"
            : "upada_anipphanna";
    const divLabel = r.dependency === "mahabhuta"
        ? DIV_MAHABHUTA
        : r.concreteness === "nipphanna"
            ? DIV_UPADA_NIP
            : DIV_UPADA_ANIP;
    return {
        id: r.id,
        code: r.code,
        chapterRef: 10,
        paliName: r.paliName,
        gloss: r.gloss,
        sabhavaLakkhana: r.lak,
        hierarchy: {
            category: "rupa",
            divisionId: divId,
            divisionLabel: divLabel,
            subgroupId: r.subId,
            subgroupLabel: r.subLabel,
        },
        edges: makeEdges(role, r.lakPali, r.lak, r.rasaPali, r.rasa, r.paccPali, r.pacc, r.padPali, r.pad),
        profile: {
            kind: "rupa",
            dependency: r.dependency,
            concreteness: r.concreteness,
            kalapaRole: r.kalapaRole,
            incompatibleRupaIds: r.incompatible ?? [],
        },
    };
});
export const NIBBANA_TILE_1 = {
    id: "nb_01",
    code: "NB-01",
    chapterRef: 11,
    paliName: "Nibbāna (Asaṅkhatadhātu)",
    gloss: L("Nibbāna — Realidade Última Incondicionada", "Nibbāna — Unconditioned Ultimate Reality", "Nibbāna — Realidad Última Incondicionada"),
    sabhavaLakkhana: L("Paz suprema (santi-lakkhaṇa), isenta de nascimento, envelhecimento e dissolução", "Supreme peace (santi-lakkhaṇa), devoid of arising, aging, and dissolution", "Paz suprema (santi-lakkhaṇa), exenta de surgimiento, vejez y disolución"),
    hierarchy: {
        category: "nibbana",
        divisionId: "asankhata_dhatu",
        divisionLabel: L("Asaṅkhata Dhātu (Elemento Incondicionado)", "Asaṅkhata Dhātu (Unconditioned Element)", "Asaṅkhata Dhātu (Elemento Incondicionado)"),
        subgroupId: "accuta_pada",
        subgroupLabel: L("Accuta Pada (Estado Imortal)", "Accuta Pada (Deathless State)", "Accuta Pada (Estado Inmortal)"),
    },
    edges: makeEdges("nibbana_asankhata", "Santi-lakkhaṇa · Asaṅkhata", L("Paz incondicionada (não entra em co-emergência nem kalāpa)", "Unconditioned peace (never enters co-arising or kalāpa)", "Paz incondicionada (no entra en co-emergencia ni kalāpa)"), "Accuti-rasa · Asaṃsaṭṭha", L("Função de não-perecer / consolo último (ontologicamente discreto)", "Function of deathlessness / ultimate comfort (ontologically discrete)", "Función de no perecer (ontológicamente discreto)"), "Animitta · Nippapañca", L("Manifestação sem sinais nem proliferação condicionada", "Signless manifestation devoid of conditioned proliferation", "Manifestación sin signos ni proliferación"), "Apadaṭṭhāna · Appaccaya", L("Sem causa próxima produtora (alcançável pelo Caminho, jamais produzido)", "Without producing proximate cause (attained by the Path, never produced)", "Sin causa próxima productora (alcanzado por el Sendero, nunca producido)")),
    profile: { kind: "nibbana" },
};
//# sourceMappingURL=synthesis-catalog-dhammas.js.map