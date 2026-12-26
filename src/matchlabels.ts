const keys =
  'title cpu public private local all games wins losses draws rate streak best history empty replay back move previous next play pause older newer legacy mixed temporary unavailable timeout resign side mode level easy normal medium hard extreme expert quick classic off'.split(
    ' ',
  )
const translations: Record<string, string> = {
  en: 'Match record|Computer|Online|Friends|Same device|All|Games|Wins|Losses|Draws|Win rate|Win streak|Best streak|Match history|No completed games yet|Replay|Back|Move|Previous move|Next move|Play|Pause|Older|Newer|Earlier records|Online includes friends|Storage unavailable. New results may be temporary.|No move log available|Time out|Resignation|Player|Mode|Difficulty|Easy|Normal|Medium|Hard|Extreme|Expert|Quick|Classic|Off',
  he: 'מאזן משחקים|מחשב|ברשת|חברים|במכשיר אחד|הכול|משחקים|ניצחונות|הפסדים|תיקו|אחוז ניצחונות|רצף ניצחונות|שיא רצוף|היסטוריית משחקים|עדיין אין משחקים שהסתיימו|שחזור|חזרה|מהלך|מהלך קודם|מהלך הבא|הפעלה|השהיה|ישנים יותר|חדשים יותר|המאזן הקודם|המאזן הישן ברשת כולל חברים|האחסון אינו זמין. ייתכן שתוצאות חדשות יישמרו זמנית בלבד.|אין תיעוד מהלכים|נגמר הזמן|כניעה|שחקן|מצב|רמת קושי|קל|רגיל|בינוני|קשה|קיצוני|מומחה|מהיר|קלאסי|כבוי',
  ar: 'سجل المباريات|الحاسوب|عبر الإنترنت|الأصدقاء|جهاز واحد|الكل|المباريات|فوز|خسارة|تعادل|نسبة الفوز|انتصارات متتالية|أفضل سلسلة|سجل المباريات|لم تنتهِ أي مباراة بعد|إعادة العرض|رجوع|نقلة|النقلة السابقة|النقلة التالية|تشغيل|إيقاف مؤقت|أقدم|أحدث|السجل السابق|يشمل اللعب عبر الإنترنت الأصدقاء سابقًا|التخزين غير متاح. قد تكون النتائج الجديدة مؤقتة.|لا يوجد سجل للنقلات|انتهى الوقت|استسلام|اللاعب|النمط|الصعوبة|سهل|عادي|متوسط|صعب|شديد|خبير|سريع|كلاسيكي|معطّل',
  fr: 'Bilan des parties|Ordinateur|En ligne|Amis|Même appareil|Tout|Parties|Victoires|Défaites|Nuls|Taux de victoire|Série en cours|Meilleure série|Historique|Aucune partie terminée|Revoir|Retour|Coup|Coup précédent|Coup suivant|Lecture|Pause|Plus ancien|Plus récent|Ancien bilan|Les parties en ligne incluent les amis|Stockage indisponible. Les nouveaux résultats peuvent être temporaires.|Aucun coup enregistré|Temps écoulé|Abandon|Joueur|Mode|Difficulté|Facile|Normal|Moyen|Difficile|Extrême|Expert|Rapide|Classique|Sans limite',
  es: 'Estadísticas|Computadora|En línea|Amigos|Mismo dispositivo|Todo|Partidas|Victorias|Derrotas|Empates|% de victorias|Racha actual|Mejor racha|Historial|Aún no hay partidas terminadas|Repetición|Volver|Jugada|Jugada anterior|Jugada siguiente|Reproducir|Pausa|Anteriores|Recientes|Registro anterior|El total en línea incluye amigos|Almacenamiento no disponible. Los resultados nuevos pueden ser temporales.|No hay jugadas guardadas|Tiempo agotado|Rendición|Jugador|Modo|Dificultad|Fácil|Normal|Media|Difícil|Extrema|Experto|Rápida|Clásica|Sin límite',
  pt: 'Estatísticas|Computador|Online|Amigos|Mesmo aparelho|Tudo|Partidas|Vitórias|Derrotas|Empates|Taxa de vitória|Sequência atual|Melhor sequência|Histórico|Nenhuma partida concluída|Rever|Voltar|Jogada|Jogada anterior|Próxima jogada|Reproduzir|Pausar|Anteriores|Recentes|Registro anterior|O total online inclui amigos|Sem armazenamento. Os novos resultados podem ser temporários.|Sem jogadas registradas|Tempo esgotado|Desistência|Jogador|Modo|Dificuldade|Fácil|Normal|Médio|Difícil|Extremo|Especialista|Rápido|Clássico|Sem limite',
  de: 'Spielbilanz|Computer|Online|Freunde|Ein Gerät|Alle|Spiele|Siege|Niederlagen|Remis|Siegquote|Siegesserie|Beste Serie|Spielverlauf|Noch keine beendeten Spiele|Wiedergabe|Zurück|Zug|Voriger Zug|Nächster Zug|Abspielen|Pause|Ältere|Neuere|Frühere Bilanz|Online enthält auch Freundschaftsspiele|Speicher nicht verfügbar. Neue Ergebnisse bleiben eventuell nur vorübergehend erhalten.|Keine Züge gespeichert|Zeit abgelaufen|Aufgabe|Spieler|Modus|Schwierigkeit|Leicht|Normal|Mittel|Schwer|Extrem|Experte|Schnell|Klassisch|Aus',
  it: 'Statistiche|Computer|Online|Amici|Stesso dispositivo|Tutto|Partite|Vittorie|Sconfitte|Pareggi|% vittorie|Serie attuale|Serie migliore|Cronologia|Nessuna partita completata|Rivedi|Indietro|Mossa|Mossa precedente|Mossa successiva|Riproduci|Pausa|Meno recenti|Più recenti|Risultati passati|Il totale online include gli amici|Memoria non disponibile. I nuovi risultati potrebbero essere temporanei.|Nessuna mossa registrata|Tempo scaduto|Resa|Giocatore|Modalità|Difficoltà|Facile|Normale|Media|Difficile|Estrema|Esperto|Rapida|Classica|Disattivato',
  ru: 'Статистика|Компьютер|Онлайн|Друзья|На одном экране|Все|Игры|Победы|Поражения|Ничьи|Доля побед|Серия побед|Лучшая серия|История игр|Завершённых игр пока нет|Повтор|Назад|Ход|Предыдущий ход|Следующий ход|Смотреть|Пауза|Старые|Новые|Прежние итоги|В онлайн-игры включены встречи с друзьями|Хранилище недоступно. Новые результаты могут сохраниться лишь временно.|Нет записи ходов|Время вышло|Сдача|Игрок|Режим|Сложность|Легко|Обычно|Средне|Сложно|Экстрим|Эксперт|Быстро|Классика|Выкл.',
  ja: '対戦成績|コンピューター|オンライン|友達|同じ端末|すべて|対戦数|勝利|敗北|引き分け|勝率|連勝|最多連勝|対戦履歴|完了した対戦はまだありません|リプレイ|戻る|手順|前の手|次の手|再生|一時停止|以前|最近|過去の成績|以前のオンライン成績には友達との対戦も含みます|保存できないため、新しい結果が失われる場合があります。|手順の記録なし|時間切れ|投了|プレイヤー|モード|難易度|かんたん|ふつう|中級|難しい|超難関|エキスパート|クイック|クラシック|なし',
  ko: '대전 기록|컴퓨터|온라인|친구|같은 기기|전체|경기|승리|패배|무승부|승률|현재 연승|최다 연승|경기 내역|완료한 경기가 없습니다|다시 보기|뒤로|수|이전 수|다음 수|재생|일시 정지|이전 경기|최근 경기|이전 기록|과거 온라인 기록에는 친구 대전이 포함됩니다|저장 공간을 사용할 수 없어 새 결과가 사라질 수 있습니다.|수 기록 없음|시간 초과|기권|플레이어|모드|난이도|쉬움|보통|중간|어려움|극한|전문가|빠른 대전|클래식|끄기',
  zh: '对战统计|电脑|在线|好友|同一设备|全部|对局|胜场|负场|平局|胜率|当前连胜|最高连胜|对战记录|还没有已完成的对局|回放|返回|步数|上一步|下一步|播放|暂停|较早|较新|以往战绩|以往在线战绩包含好友对局|存储不可用，新战绩可能只能暂时保留。|没有可回放的记录|超时|认输|玩家|模式|难度|简单|普通|中等|困难|极限|专家|快速|经典|关闭',
}
const results: Record<string, string> = {
  en: 'Win|Loss|Draw',
  he: 'ניצחון|הפסד|תיקו',
  ar: 'فوز|خسارة|تعادل',
  de: 'Sieg|Niederlage|Remis',
  es: 'Victoria|Derrota|Empate',
  fr: 'Victoire|Défaite|Nul',
  it: 'Vittoria|Sconfitta|Pareggio',
  pt: 'Vitória|Derrota|Empate',
  ru: 'Победа|Поражение|Ничья',
  ja: '勝利|敗北|引き分け',
  ko: '승리|패배|무승부',
  zh: '胜利|失败|平局',
}
export function historyLabels(locale: string) {
  const l = locale.toLowerCase().split('-')[0]!
  const lang = Object.hasOwn(translations, l) ? l : 'en'
  const words = (translations[lang] + '|' + results[lang]).split('|')
  const dict = new Map([...keys, 'win', 'loss', 'draw'].map((k, i) => [k, words[i]]))
  return (key: string) => dict.get(key) ?? key
}
