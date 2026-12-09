// 突觸情境：全部共用同一套模型，只改傳遞物質、預設滑桿與藥物作用
//
// mods（藥物作用，會乘上「藥物作用強度」）：
//   releaseMul  釋放量倍率      reuptakeMul 再回收倍率      receptorMul 受體反應倍率
//   efflux      轉運體反向釋放  agonist     直接活化受體    block       阻斷受體的比例
// sliders：情境的預設滑桿（沒寫的用基準值）

export const SCENARIOS = [
  {
    id: 'baseline',
    group: '基準',
    name: '基準神經傳遞',
    transmitter: 'dopamine',
    sliders: {},
    explain: {
      mechanism: '動作電位抵達軸突末端 → 囊泡釋放傳遞物質 → 與突觸後受體結合 → 被轉運體回收到突觸前（再回收），訊號結束。',
      see: '每次放電後濃度衝高，大約 40～50 ms 就被清掉，受體反應也跟著回落。',
      note: '這是其他情境的比較基準。',
    },
  },
  {
    id: 'cocaine',
    group: '成癮性物質',
    name: '古柯鹼',
    transmitter: 'dopamine',
    dose: true,
    mods: { reuptakeMul: 0.15 },
    explain: {
      mechanism: '古柯鹼堵住多巴胺轉運體，多巴胺沒辦法被回收，只能慢慢擴散、分解。',
      see: '濃度下降得很慢，下一次放電時上一次的還沒清完，受體一直被活化。',
      note: '長期使用會讓大腦減少受體（耐受性），可以到「網路」模式的「獎勵迴路／成癮」看。',
    },
  },
  {
    id: 'meth',
    group: '成癮性物質',
    name: '甲基安非他命',
    transmitter: 'dopamine',
    dose: true,
    mods: { releaseMul: 2, reuptakeMul: 0.5, efflux: 0.6 },
    explain: {
      mechanism: '甲基安非他命讓囊泡釋放更多多巴胺，還會讓轉運體「反向運作」，在沒有放電時也把多巴胺往外送。',
      see: '兩次放電之間濃度也不會回到 0（綠色轉運體在往外送），峰值比基準高很多。',
      note: '這種持續、過量的訊號會傷害多巴胺神經元。',
    },
  },
  {
    id: 'alcohol',
    chart: 'fire', // 這個情境主要改變的是受體或突觸後，預設顯示這張圖
    group: '成癮性物質',
    name: '酒精',
    transmitter: 'gaba',
    dose: true,
    mods: { receptorMul: 1.8 },
    explain: {
      mechanism: '酒精增強 GABA-A 受體的反應：同樣多的 GABA，抑制效果更強。',
      see: '受體反應變大，突觸後神經元的放電被壓得更低，所以反應變慢、放鬆、想睡。',
      note: '酒精也會抑制麩胺酸（NMDA 受體）訊號，這裡只呈現 GABA 的部分。',
    },
  },
  {
    id: 'nicotine',
    chart: 'resp', // 這個情境主要改變的是受體或突觸後，預設顯示這張圖
    group: '成癮性物質',
    name: '尼古丁',
    transmitter: 'acetylcholine',
    dose: true,
    mods: { agonist: 40 },
    explain: {
      mechanism: '尼古丁長得像乙醯膽鹼，可以直接和菸鹼型乙醯膽鹼受體結合並活化它（致效劑）。',
      see: '粉紅色的尼古丁分子佔住受體，就算沒有放電，受體也一直被活化。',
      note: '長時間活化會讓受體減敏（不在這個模型裡）；菸鹼型受體也會間接促進多巴胺釋放。',
    },
  },
  {
    id: 'caffeine',
    chart: 'fire', // 這個情境主要改變的是受體或突觸後，預設顯示這張圖
    group: '成癮性物質',
    name: '咖啡因',
    transmitter: 'adenosine',
    dose: true,
    mods: { block: 0.7 },
    explain: {
      mechanism: '腺苷是讓人想睡的抑制訊號。咖啡因佔住腺苷受體但不活化它（拮抗劑），腺苷就結合不上去。',
      see: '灰色的受體被咖啡因堵住，抑制訊號變弱，突觸後神經元反而更活躍，所以覺得清醒。',
      note: '腺苷並沒有變少，咖啡因代謝完之後，累積的腺苷又能發揮作用。',
    },
  },
  {
    id: 'depression',
    group: '疾病（假設模型）',
    name: '憂鬱症',
    transmitter: 'serotonin',
    sliders: { release: 40, receptor: 65 },
    explain: {
      mechanism: '假設模型：血清素釋放減少、受體反應變弱，情緒調節的訊號偏弱。',
      see: '濃度峰值和受體反應都比基準低。',
      note: '憂鬱症的成因很複雜（基因、壓力、發炎、神經迴路等），不能歸因於單一傳遞物質；這裡只呈現其中一種假說，不是完整的疾病模型。',
    },
  },
  {
    id: 'anxiety',
    chart: 'fire', // 這個情境主要改變的是受體或突觸後，預設顯示這張圖
    group: '疾病（假設模型）',
    name: '焦慮症',
    transmitter: 'gaba',
    sliders: { release: 35 },
    explain: {
      mechanism: '假設模型：杏仁核等威脅相關迴路的 GABA 抑制調節減弱。',
      see: '抑制訊號變弱，突觸後神經元的放電比基準高，好像「煞車」不夠力。',
      note: '焦慮症也和多個系統與迴路有關，這裡只呈現抑制調節這一個機制。',
    },
  },
  {
    id: 'ssri',
    group: '藥物治療',
    name: '抗憂鬱藥物 SSRI',
    transmitter: 'serotonin',
    dose: true,
    sliders: { release: 40, receptor: 65 },
    mods: { reuptakeMul: 0.3 },
    explain: {
      mechanism: 'SSRI（選擇性血清素再回收抑制劑）阻斷血清素轉運體，讓血清素在突觸間隙停留更久。這裡從「憂鬱症」的參數開始。',
      see: '把藥物作用強度從 0 慢慢拉高，平均濃度和受體反應會往基準靠近。',
      note: '臨床上 SSRI 通常要數週才有效，機制不只是濃度增加。本模擬僅供教學，不是用藥建議。',
    },
  },
  {
    id: 'epilepsy',
    group: '其他',
    name: '癲癇',
    transmitter: 'glutamate',
    sliders: { rate: 20, reuptake: 45 },
    explain: {
      mechanism: '假設模型：突觸前高頻放電，加上麩胺酸回收變慢，興奮訊號一直累積。',
      see: '濃度一波疊一波，受體幾乎沒有休息，突觸後神經元持續高頻放電。',
      note: '癲癇的關鍵是很多神經元「異常同步放電」，這要在網路裡才看得到：到「網路」模式的「癲癇（抑制失效）」。',
    },
    link: { mode: 'network', scenario: 'epilepsy', label: '到網路模式看癲癇' },
  },
  {
    id: 'learning',
    chart: 'resp', // 這個情境主要改變的是受體或突觸後，預設顯示這張圖
    group: '其他',
    name: '學習與記憶',
    transmitter: 'glutamate',
    sliders: {},
    action: { label: '高頻刺激（誘發長期增強 LTP）', receptorStep: 15, receptorMax: 160 },
    explain: {
      mechanism: '長期增強（LTP）：突觸被高頻刺激後，突觸後會增加 AMPA 受體，同樣的麩胺酸造成更大的反應。',
      see: '每按一次「高頻刺激」，受體反應能力就上升，受體反應和突觸後放電都變大，而釋放量沒變。',
      note: '這就是「突觸連結強度改變」。到「網路」模式的「學習新知」可以看到整條路徑怎麼被強化。',
    },
    link: { mode: 'network', scenario: 'learning', label: '到網路模式看學習新知' },
  },
];

export function getSynScenario(id) {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
