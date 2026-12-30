/* AUTO-GENERATED from clean/teams/bp_sim_data.json — 猫娘BP 模拟器数据（环境：S3 第一阶段 / 第10期 奇点扩张；内测版：主角四形态拆分 + 兜底3000） */
(function(root, factory){
  if (typeof module !== 'undefined' && module.exports) { module.exports = factory(); }
  else { root.WuwaBP = root.WuwaBP || {}; root.WuwaBP.Data = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function(){
  const DRAFT_STEPS = [
  {
    "side": "A",
    "action": "ban",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "ban",
    "count": 1,
    "round": 1
  },
  {
    "side": "A",
    "action": "ban",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "ban",
    "count": 1,
    "round": 1
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 1
  },
  {
    "side": "B",
    "action": "ban",
    "count": 1,
    "round": 2
  },
  {
    "side": "A",
    "action": "ban",
    "count": 1,
    "round": 2
  },
  {
    "side": "A",
    "action": "ban",
    "count": 1,
    "round": 2
  },
  {
    "side": "B",
    "action": "ban",
    "count": 1,
    "round": 2
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "A",
    "action": "pick",
    "count": 1,
    "round": 2
  },
  {
    "side": "B",
    "action": "pick",
    "count": 1,
    "round": 2
  }
];
  const RAW = {
  "roster": [
    {
      "id": "1102",
      "name": "散华",
      "element": "冷凝",
      "rarity": 4,
      "role_tags": "快速协奏/普攻伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1102.webp"
    },
    {
      "id": "1103",
      "name": "白芷",
      "element": "冷凝",
      "rarity": 4,
      "role_tags": "生存治疗/协同攻击/伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1103.webp"
    },
    {
      "id": "1104",
      "name": "凌阳",
      "element": "冷凝",
      "rarity": 5,
      "role_tags": "主力输出",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1104.webp",
      "removed": true
    },
    {
      "id": "1105",
      "name": "折枝",
      "element": "冷凝",
      "rarity": 5,
      "role_tags": "快速协奏/普攻伤害/协同攻击/共鸣解放充能/冷凝伤害加深/共鸣技能伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1105.webp"
    },
    {
      "id": "1106",
      "name": "釉瑚",
      "element": "冷凝",
      "rarity": 4,
      "role_tags": "生存治疗/共鸣技能伤害/共振摧毁/协同攻击伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1106.webp",
      "removed": true
    },
    {
      "id": "1107",
      "name": "珂莱塔",
      "element": "冷凝",
      "rarity": 5,
      "role_tags": "主力输出/共鸣技能伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1107.webp"
    },
    {
      "id": "1108",
      "name": "绯雪",
      "element": "冷凝",
      "rarity": 5,
      "role_tags": "主力输出/共鸣解放伤害/霜渐",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 1,
      "frost": 1,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1108.webp"
    },
    {
      "id": "1109",
      "name": "洛瑟菈",
      "element": "冷凝",
      "rarity": 5,
      "role_tags": "快速协奏/普攻伤害/霜渐/声骸技能伤害加深/声骸技能伤害",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 1,
      "res_element": "冷凝",
      "is_amp": 1,
      "lib": 0,
      "frost": 1,
      "pojun": 0,
      "echo": 1,
      "avatar": "assets/avatars/1109.webp"
    },
    {
      "id": "1110",
      "name": "穗穗",
      "element": "冷凝",
      "rarity": 5,
      "role_tags": "生存治疗/伤害加深/霜渐",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "湮灭",
      "is_amp": 1,
      "lib": 0,
      "frost": 1,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1110.webp"
    },
    {
      "id": "1202",
      "name": "炽霞",
      "element": "热熔",
      "rarity": 4,
      "role_tags": "主力输出",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1202.webp",
      "removed": true
    },
    {
      "id": "1203",
      "name": "安可",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "主力输出/普攻伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1203.webp"
    },
    {
      "id": "1204",
      "name": "莫特斐",
      "element": "热熔",
      "rarity": 4,
      "role_tags": "快速协奏/共鸣解放伤害/协同攻击/重击伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1204.webp"
    },
    {
      "id": "1205",
      "name": "长离",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "主力输出/共鸣技能伤害/热熔伤害加深/共鸣解放伤害加深",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1205.webp"
    },
    {
      "id": "1206",
      "name": "布兰特",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "生存治疗/普攻伤害/热熔伤害加深/共鸣技能伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1206.webp"
    },
    {
      "id": "1207",
      "name": "露帕",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "快速协奏/共鸣解放伤害/热熔伤害加深/普攻伤害加深",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "热熔",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1207.webp"
    },
    {
      "id": "1208",
      "name": "嘉贝莉娜",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1208.webp"
    },
    {
      "id": "1209",
      "name": "莫宁",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "生存治疗/伤害加深/震谐响应/偏谐值累积效率/集谐响应",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1209.webp"
    },
    {
      "id": "1210",
      "name": "爱弥斯",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "主力输出/共鸣解放伤害/伤害加深/聚爆/震谐响应",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1210.webp"
    },
    {
      "id": "1211",
      "name": "达妮娅",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "快速协奏/共鸣解放伤害/牵引/聚爆/谐度破坏增幅/集谐响应",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "热熔",
      "is_amp": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1211.webp"
    },
    {
      "id": "1212",
      "name": "景燃",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1212.webp"
    },
    {
      "id": "1301",
      "name": "卡卡罗",
      "element": "导电",
      "rarity": 5,
      "role_tags": "主力输出/共鸣解放伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1301.webp"
    },
    {
      "id": "1302",
      "name": "吟霖",
      "element": "导电",
      "rarity": 5,
      "role_tags": "快速协奏/共鸣技能伤害/协同攻击/导电伤害加深/共鸣解放伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1302.webp"
    },
    {
      "id": "1303",
      "name": "渊武",
      "element": "导电",
      "rarity": 4,
      "role_tags": "快速协奏/协同攻击/共振摧毁/抗打断",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1303.webp",
      "removed": true
    },
    {
      "id": "1304",
      "name": "今汐",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "主力输出/共鸣技能伤害/同奏",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 1,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1304.webp"
    },
    {
      "id": "1305",
      "name": "相里要",
      "element": "导电",
      "rarity": 5,
      "role_tags": "主力输出/共鸣解放伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1305.webp"
    },
    {
      "id": "1306",
      "name": "奥古斯塔",
      "element": "导电",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害/伤害加深",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1306.webp"
    },
    {
      "id": "1307",
      "name": "卜灵",
      "element": "导电",
      "rarity": 4,
      "role_tags": "生存治疗/伤害加深/电磁",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1307.webp"
    },
    {
      "id": "1308",
      "name": "丽贝卡",
      "element": "导电",
      "rarity": 5,
      "role_tags": "快速协奏/普攻伤害/重击伤害加深/谐度破坏增幅/骇破响应",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1308.webp"
    },
    {
      "id": "1309",
      "name": "漂泊者·导电",
      "element": "导电",
      "rarity": 5,
      "role_tags": "快速协奏/共鸣技能伤害/电磁",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp"
    },
    {
      "id": "1406",
      "name": "漂泊者·气动",
      "element": "气动",
      "rarity": 5,
      "role_tags": "生存治疗/共鸣技能伤害/风蚀",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp"
    },
    {
      "id": "1501",
      "name": "漂泊者·衍射",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "快速协奏/凝滞",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp"
    },
    {
      "id": "1604",
      "name": "漂泊者·湮灭",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "主力输出",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp"
    },
    {
      "id": "1311",
      "name": "心",
      "element": "导电",
      "rarity": 5,
      "role_tags": "主力输出/共鸣技能伤害/协同攻击/电磁/同奏",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 1,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1311.webp"
    },
    {
      "id": "1312",
      "name": "锁暝",
      "element": "导电",
      "rarity": 5,
      "role_tags": "快速协奏/普攻伤害/导电伤害加深/共鸣技能伤害加深/同奏",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 1,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1312.webp"
    },
    {
      "id": "1402",
      "name": "秧秧",
      "element": "气动",
      "rarity": 4,
      "role_tags": "快速协奏/牵引/共鸣解放充能",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1402.webp"
    },
    {
      "id": "1403",
      "name": "秋水",
      "element": "气动",
      "rarity": 4,
      "role_tags": "快速协奏/气动伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1403.webp",
      "removed": true
    },
    {
      "id": "1404",
      "name": "忌炎",
      "element": "气动",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害/牵引",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1404.webp"
    },
    {
      "id": "1405",
      "name": "鉴心",
      "element": "气动",
      "rarity": 5,
      "role_tags": "生存治疗/重击伤害/牵引/共鸣解放伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1405.webp",
      "removed": true
    },
    {
      "id": "1407",
      "name": "夏空",
      "element": "气动",
      "rarity": 5,
      "role_tags": "快速协奏/牵引/风蚀",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1407.webp"
    },
    {
      "id": "1409",
      "name": "卡提希娅",
      "element": "气动",
      "rarity": 5,
      "role_tags": "主力输出/牵引/气动伤害加深/风蚀",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1409.webp"
    },
    {
      "id": "1410",
      "name": "尤诺",
      "element": "气动",
      "rarity": 5,
      "role_tags": "生存治疗/快速协奏/共鸣解放伤害/重击伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1410.webp"
    },
    {
      "id": "1411",
      "name": "仇远",
      "element": "气动",
      "rarity": 5,
      "role_tags": "快速协奏/重击伤害/声骸技能伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 1,
      "avatar": "assets/avatars/1411.webp"
    },
    {
      "id": "1412",
      "name": "西格莉卡",
      "element": "气动",
      "rarity": 5,
      "role_tags": "主力输出/牵引/声骸技能伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 1,
      "avatar": "assets/avatars/1412.webp"
    },
    {
      "id": "1413",
      "name": "清宵",
      "element": "气动",
      "rarity": 5,
      "role_tags": "主力输出/集谐响应",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1413.webp"
    },
    {
      "id": "1503",
      "name": "维里奈",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "生存治疗/协同攻击/伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1503.webp"
    },
    {
      "id": "1504",
      "name": "灯灯",
      "element": "导电",
      "rarity": 4,
      "role_tags": "主力输出/普攻伤害/共鸣技能伤害加深",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1504.webp"
    },
    {
      "id": "1505",
      "name": "守岸人",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "生存治疗/牵引/伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1505.webp"
    },
    {
      "id": "1506",
      "name": "菲比",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "主力输出/快速协奏/光噪",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "衍射",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1506.webp"
    },
    {
      "id": "1507",
      "name": "赞妮",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害/衍射伤害加深/光噪",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1507.webp"
    },
    {
      "id": "1508",
      "name": "千咲",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "生存治疗/共鸣解放伤害/虚湮",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "湮灭",
      "is_amp": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1508.webp"
    },
    {
      "id": "1509",
      "name": "琳奈",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "快速协奏/普攻伤害/伤害加深/共鸣解放伤害加深/震谐响应/谐度破坏增幅/集谐响应",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1509.webp"
    },
    {
      "id": "1510",
      "name": "陆·赫斯",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "主力输出/普攻伤害/集谐响应",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1510.webp"
    },
    {
      "id": "1511",
      "name": "露西",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害/普攻伤害加深/骇破响应",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1511.webp"
    },
    {
      "id": "1512",
      "name": "莉莉",
      "element": "衍射",
      "rarity": 5,
      "role_tags": "生存治疗/牵引/伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 1,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1512.webp"
    },
    {
      "id": "1601",
      "name": "桃祈",
      "element": "湮灭",
      "rarity": 4,
      "role_tags": "生存治疗/共鸣解放伤害/共鸣技能伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1601.webp"
    },
    {
      "id": "1602",
      "name": "丹瑾",
      "element": "湮灭",
      "rarity": 4,
      "role_tags": "快速协奏/湮灭伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1602.webp",
      "removed": true
    },
    {
      "id": "1603",
      "name": "椿",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "主力输出/快速协奏/普攻伤害",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1603.webp"
    },
    {
      "id": "1606",
      "name": "洛可可",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "快速协奏/重击伤害/牵引/湮灭伤害加深/普攻伤害加深",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1606.webp"
    },
    {
      "id": "1607",
      "name": "坎特蕾拉",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "生存治疗/快速协奏/普攻伤害/协同攻击/湮灭伤害加深/共鸣技能伤害加深",
      "is_main": 0,
      "is_healer": 1,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1607.webp"
    },
    {
      "id": "1608",
      "name": "弗洛洛",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "主力输出/共鸣技能伤害/湮灭伤害加深/重击伤害加深",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1608.webp"
    },
    {
      "id": "1610",
      "name": "秧秧·玄翎",
      "element": "湮灭",
      "rarity": 5,
      "role_tags": "主力输出/重击伤害/牵引/虚湮",
      "is_main": 1,
      "is_healer": 0,
      "is_fast_switch": 0,
      "shield": 0,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "basic_focus": 0,
      "res_element": "",
      "is_amp": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1610.webp"
    },
    {
      "id": "1701",
      "name": "安娜",
      "element": "热熔",
      "rarity": 5,
      "role_tags": "快速协奏/普攻伤害/伤害加深/普攻伤害加深/谐度破坏",
      "is_main": 0,
      "is_healer": 0,
      "is_fast_switch": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "basic_focus": 1,
      "res_element": "",
      "is_amp": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1701.webp"
    }
  ],
  "weights": {
    "散华": {
      "base": 3.428,
      "f2": 0.98,
      "f3": 1.05,
      "element": "冷凝",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1102.webp"
    },
    "白芷": {
      "base": 3.898,
      "f2": 1.08,
      "f3": 1.05,
      "element": "冷凝",
      "is_main": 0,
      "is_healer": 1,
      "is_2vigor": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1103.webp"
    },
    "凌阳": {
      "base": 5.8,
      "f2": 1,
      "f3": 1,
      "element": "冷凝",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1104.webp"
    },
    "折枝": {
      "base": 5.282,
      "f2": 0.98,
      "f3": 1.05,
      "element": "冷凝",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1105.webp"
    },
    "釉瑚": {
      "base": 4.2,
      "f2": 1.08,
      "f3": 1.05,
      "element": "冷凝",
      "is_main": 0,
      "is_healer": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1106.webp"
    },
    "珂莱塔": {
      "base": 4.954,
      "f2": 1.121,
      "f3": 1,
      "element": "冷凝",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1107.webp"
    },
    "绯雪": {
      "base": 8.313,
      "f2": 1,
      "f3": 1,
      "element": "冷凝",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 1,
      "frost": 1,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1108.webp"
    },
    "洛瑟菈": {
      "base": 4.054,
      "f2": 1.21,
      "f3": 1.05,
      "element": "冷凝",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "冷凝",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 1,
      "pojun": 0,
      "echo": 1,
      "avatar": "assets/avatars/1109.webp"
    },
    "穗穗": {
      "base": 6.094,
      "f2": 1.203,
      "f3": 1.28,
      "element": "冷凝",
      "is_main": 0,
      "is_healer": 1,
      "is_2vigor": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "湮灭",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 1,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1110.webp"
    },
    "炽霞": {
      "base": 5.8,
      "f2": 1,
      "f3": 1,
      "element": "热熔",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1202.webp"
    },
    "安可": {
      "base": 5.168,
      "f2": 1,
      "f3": 1,
      "element": "热熔",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1203.webp"
    },
    "莫特斐": {
      "base": 4.852,
      "f2": 0.98,
      "f3": 0.85,
      "element": "热熔",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1204.webp"
    },
    "长离": {
      "base": 4.738,
      "f2": 0.82,
      "f3": 1,
      "element": "热熔",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1205.webp"
    },
    "布兰特": {
      "base": 4.791,
      "f2": 0.925,
      "f3": 1.05,
      "element": "热熔",
      "is_main": 0,
      "is_healer": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1206.webp"
    },
    "露帕": {
      "base": 5.629,
      "f2": 1.07,
      "f3": 1.28,
      "element": "热熔",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "热熔",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1207.webp"
    },
    "嘉贝莉娜": {
      "base": 5.636,
      "f2": 1,
      "f3": 1,
      "element": "热熔",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1208.webp"
    },
    "莫宁": {
      "base": 5.153,
      "f2": 1.08,
      "f3": 1.222,
      "element": "热熔",
      "is_main": 0,
      "is_healer": 1,
      "is_2vigor": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1209.webp"
    },
    "爱弥斯": {
      "base": 5.962,
      "f2": 1.08,
      "f3": 1,
      "element": "热熔",
      "is_main": 1,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1210.webp"
    },
    "达妮娅": {
      "base": 6.948,
      "f2": 1.28,
      "f3": 1.171,
      "element": "热熔",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "热熔",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1211.webp"
    },
    "景燃": {
      "base": 6.813,
      "f2": 1,
      "f3": 1,
      "element": "热熔",
      "is_main": 1,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1212.webp"
    },
    "卡卡罗": {
      "base": 4.855,
      "f2": 1,
      "f3": 1,
      "element": "导电",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1301.webp"
    },
    "吟霖": {
      "base": 5.322,
      "f2": 0.98,
      "f3": 1.05,
      "element": "导电",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1302.webp"
    },
    "渊武": {
      "base": 4.2,
      "f2": 1.08,
      "f3": 1.05,
      "element": "导电",
      "is_main": 0,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1303.webp"
    },
    "今汐": {
      "base": 3.442,
      "f2": 1.074,
      "f3": 1,
      "element": "衍射",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 1,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1304.webp"
    },
    "相里要": {
      "base": 3.288,
      "f2": 1,
      "f3": 1,
      "element": "导电",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1305.webp"
    },
    "奥古斯塔": {
      "base": 4.752,
      "f2": 1.08,
      "f3": 1,
      "element": "导电",
      "is_main": 1,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1306.webp"
    },
    "卜灵": {
      "base": 5.234,
      "f2": 0.82,
      "f3": 1.05,
      "element": "导电",
      "is_main": 0,
      "is_healer": 1,
      "is_2vigor": 1,
      "shield": 0,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1307.webp"
    },
    "丽贝卡": {
      "base": 5.515,
      "f2": 1.167,
      "f3": 1.05,
      "element": "导电",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1308.webp"
    },
    "漂泊者·导电": {
      "base": 5.114,
      "f2": 1.08,
      "f3": 1.05,
      "element": "导电",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 1,
      "negative": 1,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp",
      "is_rover": 1
    },
    "漂泊者·气动": {
      "base": 5.114,
      "f2": 1.08,
      "f3": 1.05,
      "element": "气动",
      "is_main": 0,
      "is_healer": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp",
      "is_rover": 1
    },
    "漂泊者·衍射": {
      "base": 5.114,
      "f2": 1.08,
      "f3": 1.05,
      "element": "衍射",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp",
      "is_rover": 1
    },
    "漂泊者·湮灭": {
      "base": 5.114,
      "f2": 1.08,
      "f3": 1.05,
      "element": "湮灭",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1501.webp",
      "is_rover": 1
    },
    "心": {
      "base": 6.101,
      "f2": 1,
      "f3": 1,
      "element": "导电",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 1,
      "electro": 1,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1311.webp"
    },
    "锁暝": {
      "base": 8.768,
      "f2": 1.28,
      "f3": 1.05,
      "element": "导电",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 1,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1312.webp"
    },
    "秧秧": {
      "base": 5.298,
      "f2": 1.08,
      "f3": 1.05,
      "element": "气动",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1402.webp"
    },
    "秋水": {
      "base": 4.2,
      "f2": 1.08,
      "f3": 1.05,
      "element": "气动",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1403.webp"
    },
    "忌炎": {
      "base": 4.523,
      "f2": 1,
      "f3": 1,
      "element": "气动",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1404.webp"
    },
    "鉴心": {
      "base": 4.2,
      "f2": 0.981,
      "f3": 1.05,
      "element": "气动",
      "is_main": 0,
      "is_healer": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1405.webp"
    },
    "夏空": {
      "base": 3.923,
      "f2": 0.98,
      "f3": 1.186,
      "element": "气动",
      "is_main": 0,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1407.webp"
    },
    "卡提希娅": {
      "base": 7.428,
      "f2": 1.08,
      "f3": 1,
      "element": "气动",
      "is_main": 1,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1409.webp"
    },
    "尤诺": {
      "base": 5.706,
      "f2": 1.28,
      "f3": 1.195,
      "element": "气动",
      "is_main": 0,
      "is_healer": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1410.webp"
    },
    "仇远": {
      "base": 6.23,
      "f2": 1.021,
      "f3": 1.017,
      "element": "气动",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 1,
      "avatar": "assets/avatars/1411.webp"
    },
    "西格莉卡": {
      "base": 7.644,
      "f2": 1,
      "f3": 1,
      "element": "气动",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 1,
      "avatar": "assets/avatars/1412.webp"
    },
    "清宵": {
      "base": 8.474,
      "f2": 1,
      "f3": 1,
      "element": "气动",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1413.webp"
    },
    "维里奈": {
      "base": 3.945,
      "f2": 1.08,
      "f3": 1.05,
      "element": "衍射",
      "is_main": 0,
      "is_healer": 1,
      "is_2vigor": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1503.webp"
    },
    "灯灯": {
      "base": 4.608,
      "f2": 0.86,
      "f3": 1,
      "element": "导电",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1504.webp"
    },
    "守岸人": {
      "base": 4.529,
      "f2": 1.08,
      "f3": 1.139,
      "element": "衍射",
      "is_main": 0,
      "is_healer": 1,
      "is_2vigor": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1505.webp"
    },
    "菲比": {
      "base": 4.723,
      "f2": 1.28,
      "f3": 1.041,
      "element": "衍射",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "衍射",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1506.webp"
    },
    "赞妮": {
      "base": 5.997,
      "f2": 1.08,
      "f3": 1,
      "element": "衍射",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1507.webp"
    },
    "千咲": {
      "base": 5.677,
      "f2": 1.28,
      "f3": 1.28,
      "element": "湮灭",
      "is_main": 0,
      "is_healer": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "湮灭",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1508.webp"
    },
    "琳奈": {
      "base": 5.824,
      "f2": 1.28,
      "f3": 1.05,
      "element": "衍射",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 1,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1509.webp"
    },
    "陆·赫斯": {
      "base": 5.567,
      "f2": 1,
      "f3": 1,
      "element": "衍射",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1510.webp"
    },
    "露西": {
      "base": 7.628,
      "f2": 1.08,
      "f3": 1,
      "element": "衍射",
      "is_main": 1,
      "is_healer": 0,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 1,
      "echo": 0,
      "avatar": "assets/avatars/1511.webp"
    },
    "莉莉": {
      "base": 5.746,
      "f2": 1.08,
      "f3": 1.233,
      "element": "衍射",
      "is_main": 0,
      "is_healer": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1512.webp"
    },
    "桃祈": {
      "base": 2.445,
      "f2": 0.909,
      "f3": 1.05,
      "element": "湮灭",
      "is_main": 0,
      "is_healer": 1,
      "shield": 1,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 1,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1601.webp"
    },
    "丹瑾": {
      "base": 4.21,
      "f2": 0.987,
      "f3": 1.05,
      "element": "湮灭",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1602.webp"
    },
    "椿": {
      "base": 4.032,
      "f2": 1.08,
      "f3": 1.05,
      "element": "湮灭",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 0,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1603.webp"
    },
    "洛可可": {
      "base": 5.13,
      "f2": 0.97,
      "f3": 1.05,
      "element": "湮灭",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1606.webp"
    },
    "坎特蕾拉": {
      "base": 5.545,
      "f2": 1.184,
      "f3": 1.274,
      "element": "湮灭",
      "is_main": 0,
      "is_healer": 1,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1607.webp"
    },
    "弗洛洛": {
      "base": 4.217,
      "f2": 1.08,
      "f3": 1,
      "element": "湮灭",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 1,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1608.webp"
    },
    "秧秧·玄翎": {
      "base": 6.103,
      "f2": 0.969,
      "f3": 1,
      "element": "湮灭",
      "is_main": 1,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 1,
      "res_element": "",
      "is_fast": 0,
      "is_amp": 0,
      "basic_focus": 0,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1610.webp"
    },
    "安娜": {
      "base": 8.05,
      "f2": 1,
      "f3": 1,
      "element": "热熔",
      "is_main": 0,
      "is_healer": 0,
      "shield": 0,
      "unison": 0,
      "electro": 0,
      "negative": 0,
      "res_element": "",
      "is_fast": 1,
      "is_amp": 1,
      "basic_focus": 1,
      "lib": 0,
      "frost": 0,
      "pojun": 0,
      "echo": 0,
      "avatar": "assets/avatars/1701.webp"
    }
  },
  "waves": [
    {
      "id": 195,
      "icon": "/Game/Aki/UI/UIResources/Common/Image/ImgBoss/T_Boss_33030.T_Boss_33030",
      "name": "无常凶鹭",
      "desc": "",
      "monster_id": 650000049,
      "monster_info_id": 330000030,
      "round": 1,
      "wave": 1,
      "monster_level": 100,
      "damega_rate": 834,
      "kill_score": 0,
      "score_multiplier": 1,
      "max_points": 4680,
      "estimated_hp": 5611511,
      "tag": "湮灭抗性",
      "resist_element": "湮灭",
      "trait": "击败后当前队伍免疫伤害且不被打断，持续15秒；角色受到治疗5秒内造成的伤害最终提升10%；被附加恒谐·偏移时受到的伤害最终提升30%，持续30秒（恒谐当前无角色可触发，模型暂按队伍有治疗近似10%）。材料：th.gl matrix_10；nt20 无 desc 文本。",
      "base_res": "湮灭高抗 4000 / 其他 1000"
    },
    {
      "id": 196,
      "icon": "/Game/Aki/UI/UIResources/Common/Image/ImgBoss/T_Boss_340210.T_Boss_340210",
      "name": "海维夏",
      "desc": "",
      "monster_id": 674700014,
      "monster_info_id": 340000210,
      "round": 1,
      "wave": 2,
      "monster_level": 100,
      "damega_rate": 834,
      "kill_score": 0,
      "score_multiplier": 1,
      "max_points": 4680,
      "estimated_hp": 5611511,
      "tag": "衍射抗性",
      "resist_element": "衍射",
      "trait": "击败后当前队伍免疫伤害且不被打断，持续15秒；受到的震谐伤害最终提高100%；处于震谐·偏移状态时被谐度破坏命中，受到的伤害最终提升15%，持续15秒。（模型近似：队伍带震谐标签按1.30，带谐度/pojun按1.15；100%只作用震谐伤害，未按伤害占比拆开。）材料：nanoka 340000210 desc_open + th.gl matrix_10。",
      "base_res": "衍射高抗 4000 / 其他 1000"
    },
    {
      "id": 197,
      "icon": "/Game/Aki/UI/UIResources/Common/Image/ImgBoss/T_Boss_33005.T_Boss_33005",
      "name": "飞廉之猩",
      "desc": "",
      "monster_id": 607750002,
      "monster_info_id": 330000050,
      "round": 1,
      "wave": 3,
      "monster_level": 100,
      "damega_rate": 834,
      "kill_score": 0,
      "score_multiplier": 1,
      "max_points": 4680,
      "estimated_hp": 5611511,
      "tag": "气动抗性",
      "resist_element": "气动",
      "trait": "击败后当前队伍免疫伤害且不被打断，持续15秒；受到伤害降低20%；被谐度破坏时受到伤害提升12.5%，持续至战斗结束，可叠加4层（最高+50%，与-20%同区相加为1.30倍）。（沿用 S2P4 thgl_matrix9 文本；本期 nt20 无单独机制文案，待实机复核。）",
      "base_res": "气动高抗 4000 / 其他 1000"
    },
    {
      "id": 198,
      "icon": "/Game/Aki/UI/UIResources/Common/Image/ImgBoss/T_Boss_340330.T_Boss_340330",
      "name": "天演溯心",
      "desc": "",
      "monster_id": 947000007,
      "monster_info_id": 340000330,
      "round": 1,
      "wave": 4,
      "monster_level": 100,
      "damega_rate": 834,
      "kill_score": 0,
      "score_multiplier": 1,
      "max_points": 4680,
      "estimated_hp": 5611511,
      "tag": "导电抗性",
      "resist_element": "导电",
      "trait": "击败后当前队伍免疫伤害且不被打断，持续15秒；附近角色响应同奏时获得1层【悖谬】（最多2层），每层使其受到的最终伤害提升15%（最高+30%）；【悖谬】2层时天演溯心全属性抗性为0。（模型按队伍同奏响应人数≥2触发2层；nanoka base_stats 全元素1000为字段异常，导电高抗按 nt20 tag 处理。）",
      "base_res": "导电高抗（nt20 tag；nanoka base_stats 缺失，按 tag 处理）"
    },
    {
      "id": 199,
      "icon": "/Game/Aki/UI/UIResources/Common/Image/ImgBoss/T_Boss_35220.T_Boss_35220",
      "name": "矩阵奇藏",
      "desc": "",
      "monster_id": 401800000,
      "monster_info_id": null,
      "round": 1,
      "wave": 5,
      "monster_level": 100,
      "damega_rate": 918,
      "kill_score": 1000,
      "score_multiplier": 1,
      "max_points": 6665,
      "estimated_hp": 6171024,
      "tag": "",
      "resist_element": null,
      "trait": "全属性抗性相同（模型按中性20%处理）；造成伤害获得1.1倍积分（倍率918）；击败额外+1000分。",
      "base_res": "全属性抗性相同（按中性20%处理）"
    }
  ],
  "buff": "通用强化（敌人受到伤害最终提升20%，受到共鸣技能伤害最终提升20%）",
  "k_template": 0.57,
  "source": "S3第一阶段 cycle10（raw/nanoka/nt20_4.0.3.json 4.0.3 + wuwacalc 240方案明细 + 猫眼石/TEIO/wuwawiki）；2026-12-24 核对",
  "season": "S3第一阶段（第10期）心明魇灭 / 奇点扩张",
  "win_prob_k": 4,
  "win_prob_formula": "P_A = clamp(1/(1+exp(-k*(SA-SB)/(SA+SB))), 0.01, 0.99), k=win_prob_k; relative score difference / total score",
  "valid_teams": [
    {
      "members": [
        "千咲",
        "秧秧·玄翎",
        "穗穗"
      ],
      "dps": 12.38,
      "main": "秧秧·玄翎",
      "source": "TEIO 11/02 0链全局 2min",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "心",
        "莉莉",
        "锁暝"
      ],
      "dps": 12.12,
      "main": "心",
      "source": "猫眼石v3.8 心锁莉",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "心",
        "锁暝"
      ],
      "dps": 11.06,
      "main": "心",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "心",
        "锁暝"
      ],
      "dps": 11.06,
      "main": "心",
      "source": "TEIO 11/02 0链全局",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "心",
        "穗穗",
        "锁暝"
      ],
      "dps": 11.06,
      "main": "心",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "心",
        "莫宁",
        "锁暝"
      ],
      "dps": 11,
      "main": "心",
      "source": "猫眼石v3.8 心锁莫",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "清宵",
        "莫宁",
        "达妮娅"
      ],
      "dps": 10.7,
      "main": "清宵",
      "source": "猫眼石 BV15cbZ6fEQm 标题 10.7wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "穗穗",
        "绯雪"
      ],
      "dps": 10.7,
      "main": "绯雪",
      "source": "猫眼石 BV1MdMD6jEB7 标题 DPS10.7w",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "穗穗",
        "绯雪"
      ],
      "dps": 10.5,
      "main": "绯雪",
      "source": "猫眼石 BV1ha346xE9f 标题 10.5wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "心",
        "锁暝"
      ],
      "dps": 10.4,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "穗穗",
        "达妮娅"
      ],
      "dps": 10.18,
      "main": "爱弥斯",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "秧秧·玄翎",
        "穗穗",
        "莫特斐"
      ],
      "dps": 10.18,
      "main": "秧秧·玄翎",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "莉莉",
        "西格莉卡"
      ],
      "dps": 10.07,
      "main": "西格莉卡",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "清宵",
        "琳奈",
        "莫宁"
      ],
      "dps": 10,
      "main": "清宵",
      "source": "猫眼石 BV1Cd826jEAu 标题 10wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "尤诺",
        "景燃"
      ],
      "dps": 9.9,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "尤诺",
        "景燃"
      ],
      "dps": 9.9,
      "main": "景燃",
      "source": "猫眼石 BV1X8YM68Emx 标题 dps9w9",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "景燃",
        "穗穗"
      ],
      "dps": 9.9,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "景燃",
        "莉莉"
      ],
      "dps": 9.9,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "千咲",
        "露西"
      ],
      "dps": 9.8,
      "main": "露西",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "卜灵",
        "露西"
      ],
      "dps": 9.8,
      "main": "露西",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "穗穗",
        "露西"
      ],
      "dps": 9.8,
      "main": "露西",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "莉莉",
        "露西"
      ],
      "dps": 9.8,
      "main": "露西",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "莫宁",
        "露西"
      ],
      "dps": 9.8,
      "main": "露西",
      "source": "TEIO 简介 0链露丽莫5Z全局",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "琳奈",
        "莫宁"
      ],
      "dps": 9.6,
      "main": "爱弥斯",
      "source": "猫眼石 BV1BUF8zwEEv 标题 9w6",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "莫宁",
        "达妮娅",
        "陆·赫斯"
      ],
      "dps": 9.43,
      "main": "陆·赫斯",
      "source": "TEIO 11/02 0链全局",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "卡提希娅",
        "夏空"
      ],
      "dps": 9.4,
      "main": "卡提希娅",
      "source": "猫眼石 BV19EycBNEZT 标题 9.4wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "绯雪",
        "莫宁"
      ],
      "dps": 9.4,
      "main": "绯雪",
      "source": "猫眼石 BV1trnu6ZEpT 标题 9.4wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "爱弥斯",
        "达妮娅"
      ],
      "dps": 9.3,
      "main": "爱弥斯",
      "source": "猫眼石 BV1F3Lb6pEPn 标题 9.3wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "心",
        "漂泊者·导电",
        "穗穗"
      ],
      "dps": 9.2,
      "main": "心",
      "source": "猫眼石 BV1q6ad6NEF1 标题 心雷穗 9.2wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "卜灵",
        "西格莉卡"
      ],
      "dps": 9.19,
      "main": "西格莉卡",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "守岸人",
        "西格莉卡"
      ],
      "dps": 9.19,
      "main": "西格莉卡",
      "source": "TEIO 11/02 0链全局",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "穗穗",
        "西格莉卡"
      ],
      "dps": 9.19,
      "main": "西格莉卡",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "达妮娅",
        "露帕"
      ],
      "dps": 9.08,
      "main": "嘉贝莉娜",
      "source": "wuwacalc 嘉露达 0+1 loop",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "散华",
        "穗穗",
        "锁暝"
      ],
      "dps": 9.07,
      "main": "锁暝",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "莫宁",
        "露帕"
      ],
      "dps": 9.04,
      "main": "嘉贝莉娜",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "维里奈",
        "西格莉卡"
      ],
      "dps": 8.88,
      "main": "西格莉卡",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "漂泊者·衍射",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "默认4000分（原错误套用赞菲光8.81已修正）",
      "conf": "default",
      "weak": false,
      "tier": "T2"
    },
    {
      "members": [
        "漂泊者·衍射",
        "穗穗",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "默认4000分（原错误套用赞菲光8.81已修正）",
      "conf": "default",
      "weak": false,
      "tier": "T2"
    },
    {
      "members": [
        "漂泊者·衍射",
        "莉莉",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "默认4000分（原错误套用赞菲光8.81已修正）",
      "conf": "default",
      "weak": false,
      "tier": "T2"
    },
    {
      "members": [
        "漂泊者·衍射",
        "莫宁",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "默认4000分（原错误套用赞菲光8.81已修正）",
      "conf": "default",
      "weak": false,
      "tier": "T2"
    },
    {
      "members": [
        "漂泊者·衍射",
        "菲比",
        "赞妮"
      ],
      "dps": 8.81,
      "main": "赞妮",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "嘉贝莉娜",
        "露帕"
      ],
      "dps": 8.78,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "穗穗",
        "露帕"
      ],
      "dps": 8.78,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "长离",
        "露帕"
      ],
      "dps": 8.78,
      "main": "嘉贝莉娜",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "心",
        "穗穗"
      ],
      "dps": 8.7,
      "main": "心",
      "source": "猫眼石 BV1goa26YECz 标题 8.7wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "莫特斐",
        "露帕"
      ],
      "dps": 8.66,
      "main": "嘉贝莉娜",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "卜灵",
        "嘉贝莉娜"
      ],
      "dps": 8.57,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "嘉贝莉娜",
        "穗穗"
      ],
      "dps": 8.57,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "嘉贝莉娜",
        "露帕"
      ],
      "dps": 8.57,
      "main": "嘉贝莉娜",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卡提希娅",
        "夏空",
        "漂泊者·气动"
      ],
      "dps": 8.53,
      "main": "卡提希娅",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "守岸人",
        "露西"
      ],
      "dps": 8.4,
      "main": "露西",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "守岸人",
        "心"
      ],
      "dps": 8.3,
      "main": "心",
      "source": "猫眼石 BV1sfYA6KEGm 标题 8.3wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "尤诺",
        "琳奈"
      ],
      "dps": 8.21,
      "main": "琳奈",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "尤诺",
        "琳奈"
      ],
      "dps": 8.21,
      "main": "琳奈",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "琳奈",
        "穗穗"
      ],
      "dps": 8.21,
      "main": "琳奈",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "琳奈",
        "维里奈"
      ],
      "dps": 8.21,
      "main": "琳奈",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "琳奈",
        "莉莉"
      ],
      "dps": 8.21,
      "main": "琳奈",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "秧秧·玄翎",
        "莫特斐"
      ],
      "dps": 8.2,
      "main": "秧秧·玄翎",
      "source": "猫眼石 BV1Q6Nj6mESm 标题 8.2wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "尤诺",
        "琳奈"
      ],
      "dps": 8.2,
      "main": "琳奈",
      "source": "猫眼石 BV1ckBDB3EQa 标题 8.2wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "坎特蕾拉",
        "弗洛洛",
        "莫宁"
      ],
      "dps": 8.15,
      "main": "弗洛洛",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "卜灵",
        "心"
      ],
      "dps": 8.11,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "心",
        "漂泊者·导电"
      ],
      "dps": 8.11,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "景燃",
        "莫特斐"
      ],
      "dps": 8.05,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "景燃",
        "莫特斐"
      ],
      "dps": 8.05,
      "main": "景燃",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "景燃",
        "穗穗",
        "莫特斐"
      ],
      "dps": 8.05,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "景燃",
        "维里奈",
        "莫特斐"
      ],
      "dps": 8.05,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "景燃",
        "莉莉",
        "莫特斐"
      ],
      "dps": 8.05,
      "main": "景燃",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "布兰特",
        "露帕"
      ],
      "dps": 8,
      "main": "露帕",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "布兰特",
        "露帕"
      ],
      "dps": 8,
      "main": "嘉贝莉娜",
      "source": "猫眼石 BV1SNqnBcEH1 标题 嘉船露 8w",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "守岸人",
        "尤诺"
      ],
      "dps": 8,
      "main": "奥古斯塔",
      "source": "猫眼石 BV1dNpszvELq 标题 dps高达8w",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "尤诺",
        "穗穗"
      ],
      "dps": 8,
      "main": "奥古斯塔",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "尤诺",
        "莉莉"
      ],
      "dps": 8,
      "main": "奥古斯塔",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "穗穗",
        "露帕"
      ],
      "dps": 8,
      "main": "露帕",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "长离",
        "露帕"
      ],
      "dps": 7.84,
      "main": "长离",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "穗穗",
        "长离",
        "露帕"
      ],
      "dps": 7.84,
      "main": "长离",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "莉莉",
        "长离",
        "露帕"
      ],
      "dps": 7.84,
      "main": "长离",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "莫特斐",
        "长离",
        "露帕"
      ],
      "dps": 7.84,
      "main": "莫特斐",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "卜灵",
        "弗洛洛"
      ],
      "dps": 7.71,
      "main": "弗洛洛",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "守岸人",
        "弗洛洛"
      ],
      "dps": 7.71,
      "main": "弗洛洛",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "弗洛洛",
        "穗穗"
      ],
      "dps": 7.71,
      "main": "弗洛洛",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "弗洛洛",
        "莉莉"
      ],
      "dps": 7.71,
      "main": "弗洛洛",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "弗洛洛",
        "莫宁"
      ],
      "dps": 7.71,
      "main": "弗洛洛",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "卜灵",
        "心"
      ],
      "dps": 7.4,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "心",
        "漂泊者·导电"
      ],
      "dps": 7.4,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "心",
        "灯灯"
      ],
      "dps": 7.38,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "莫宁",
        "长离",
        "露帕"
      ],
      "dps": 7.12,
      "main": "长离",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "千咲",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "奥古斯塔",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "守岸人",
        "景燃"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "守岸人",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "景燃",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "秧秧·玄翎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "秧秧·玄翎",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "秧秧·玄翎",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "丽贝卡",
        "维里奈",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "嘉贝莉娜",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "嘉贝莉娜",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "嘉贝莉娜",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "嘉贝莉娜",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "坎特蕾拉",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "弗洛洛",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "弗洛洛",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "心",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "洛瑟菈",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "仇远",
        "莫宁",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "卜灵",
        "吟霖"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "卜灵",
        "坎特蕾拉"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "卜灵",
        "布兰特"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "卜灵",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "卜灵",
        "折枝"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "吟霖",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "吟霖",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "吟霖",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "吟霖",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "吟霖",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "坎特蕾拉",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "坎特蕾拉",
        "折枝"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "坎特蕾拉",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "坎特蕾拉",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "守岸人",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "守岸人",
        "折枝"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "守岸人",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "弗洛洛",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "弗洛洛",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "弗洛洛",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "弗洛洛",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "心",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "心",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "心",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "折枝",
        "白芷"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "折枝",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "折枝",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "折枝",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "折枝",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "今汐",
        "维里奈",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "今汐",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "卡提希娅",
        "散华"
      ],
      "dps": 7.012,
      "main": "卡提希娅",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "夏空",
        "忌炎"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "夏空",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "守岸人",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "守岸人",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "弗洛洛",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "rules3默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "散华",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "洛瑟菈",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "洛瑟菈",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "漂泊者·导电",
        "爱弥斯"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "漂泊者·导电",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "漂泊者·衍射",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "爱弥斯",
        "琳奈"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "琳奈",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "秧秧·玄翎",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "穗穗",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "菲比",
        "赞妮"
      ],
      "dps": 7.012,
      "main": "赞妮",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "坎特蕾拉",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "夏空",
        "尤诺"
      ],
      "dps": 7.012,
      "main": "夏空",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "夏空",
        "忌炎"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "奥古斯塔",
        "尤诺"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "奥古斯塔",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "尤诺",
        "忌炎"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "布兰特",
        "散华"
      ],
      "dps": 7.012,
      "main": "散华",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "布兰特",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "忌炎",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "折枝",
        "珂莱塔"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "散华",
        "椿"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": true
    },
    {
      "members": [
        "卜灵",
        "散华",
        "漂泊者·湮灭"
      ],
      "dps": 7.012,
      "main": "漂泊者·湮灭",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "散华",
        "锁暝"
      ],
      "dps": 7.012,
      "main": "锁暝",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "散华",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "洛瑟菈",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "爱弥斯",
        "达妮娅"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "珂莱塔",
        "长离"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "达妮娅",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "吟霖",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "吟霖",
        "白芷"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "吟霖",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "守岸人",
        "散华"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "守岸人",
        "琳奈"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "琳奈",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "琳奈",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡卡罗",
        "秧秧",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "卡卡罗",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "卡提希娅",
        "夏空",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "卡提希娅",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "卡提希娅",
        "夏空",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "卡提希娅",
      "source": "rules3默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "卡提希娅",
        "夏空",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "卡提希娅",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "卡提希娅",
        "守岸人",
        "散华"
      ],
      "dps": 7.012,
      "main": "卡提希娅",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "卡提希娅",
        "散华",
        "漂泊者·气动"
      ],
      "dps": 7.012,
      "main": "卡提希娅",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "吟霖",
        "奥古斯塔",
        "守岸人"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "守岸人",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "守岸人",
        "洛瑟菈"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "守岸人",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "守岸人",
        "露帕"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "尤诺",
        "布兰特"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "布兰特",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "洛瑟菈",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "洛瑟菈",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "琳奈",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "维里奈",
        "露帕"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "莉莉",
        "露帕"
      ],
      "dps": 7.012,
      "main": "嘉贝莉娜",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "坎特蕾拉",
        "守岸人",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "坎特蕾拉",
        "守岸人",
        "珂莱塔"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "坎特蕾拉",
        "弗洛洛",
        "洛可可"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "坎特蕾拉",
        "弗洛洛",
        "洛瑟菈"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "坎特蕾拉",
        "弗洛洛",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "弗洛洛",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "奥古斯塔",
        "尤诺"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "守岸人",
        "忌炎"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "忌炎"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "漂泊者·气动"
      ],
      "dps": 7.012,
      "main": "夏空",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "琳奈"
      ],
      "dps": 7.012,
      "main": "夏空",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "夏空",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "忌炎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "忌炎",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "忌炎",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "忌炎",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "守岸人",
        "弗洛洛"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "守岸人",
        "琳奈"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "守岸人",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "尤诺",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "尤诺",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "白芷",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "穗穗",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "维里奈",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "莉莉",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "奥古斯塔",
        "莫宁",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "奥古斯塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "安可",
        "散华"
      ],
      "dps": 7.012,
      "main": "安可",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "尤诺",
        "忌炎"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "尤诺",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "布兰特",
        "景燃"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "布兰特",
        "珂莱塔"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "布兰特",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "弗洛洛",
        "秧秧·玄翎"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "心",
        "漂泊者·导电"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "忌炎",
        "散华"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "忌炎",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "折枝",
        "珂莱塔"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "散华",
        "椿"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": true
    },
    {
      "members": [
        "守岸人",
        "散华",
        "漂泊者·湮灭"
      ],
      "dps": 7.012,
      "main": "漂泊者·湮灭",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "散华",
        "珂莱塔"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "散华",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "景燃",
        "露帕"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "洛瑟菈",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "洛瑟菈",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "漂泊者·湮灭",
        "秧秧"
      ],
      "dps": 7.012,
      "main": "漂泊者·湮灭",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "漂泊者·衍射",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "灯灯",
        "珂莱塔"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "爱弥斯",
        "琳奈"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "爱弥斯",
        "达妮娅"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "珂莱塔",
        "琳奈"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "珂莱塔",
        "秧秧"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "珂莱塔",
        "长离"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "琳奈",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "琳奈",
        "锁暝"
      ],
      "dps": 7.012,
      "main": "锁暝",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "相里要",
        "长离"
      ],
      "dps": 7.012,
      "main": "相里要",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "秧秧·玄翎",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "莫特斐",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "达妮娅",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "长离",
        "露帕"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "安可",
        "布兰特",
        "露帕"
      ],
      "dps": 7.012,
      "main": "安可",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "安可",
        "散华",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "安可",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "安可",
        "莫宁",
        "露帕"
      ],
      "dps": 7.012,
      "main": "安可",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "安可",
        "长离",
        "露帕"
      ],
      "dps": 7.012,
      "main": "安可",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "布兰特",
        "景燃"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "忌炎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "忌炎",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "忌炎",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "忌炎",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "景燃",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "景燃",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "景燃",
        "露帕"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "琳奈",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "琳奈",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "秧秧·玄翎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "维里奈",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "尤诺",
        "莫宁",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "散华",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "散华",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "散华",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "景燃",
        "露帕"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "爱弥斯",
        "露帕"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "白芷",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "维里奈",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "莫宁",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "长离",
        "露帕"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "弗洛洛",
        "秧秧·玄翎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "弗洛洛",
        "莫宁",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "心",
        "洛瑟菈",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "心",
        "琳奈",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "心",
        "维里奈",
        "锁暝"
      ],
      "dps": 7.012,
      "main": "心",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "忌炎",
        "漂泊者·气动",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "忌炎",
        "白芷",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "忌炎",
        "穗穗",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "忌炎",
        "维里奈",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "忌炎",
        "莉莉",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "忌炎",
        "莫宁",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "忌炎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "折枝",
        "珂莱塔",
        "白芷"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "折枝",
        "珂莱塔",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "折枝",
        "珂莱塔",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "折枝",
        "穗穗",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "散华",
        "椿",
        "白芷"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": true
    },
    {
      "members": [
        "散华",
        "椿",
        "穗穗"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": true
    },
    {
      "members": [
        "散华",
        "椿",
        "维里奈"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": true
    },
    {
      "members": [
        "散华",
        "椿",
        "莉莉"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": true
    },
    {
      "members": [
        "散华",
        "椿",
        "莫宁"
      ],
      "dps": 6.135,
      "main": "椿",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": true
    },
    {
      "members": [
        "散华",
        "漂泊者·湮灭",
        "白芷"
      ],
      "dps": 7.012,
      "main": "漂泊者·湮灭",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "散华",
        "漂泊者·湮灭",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "漂泊者·湮灭",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "散华",
        "珂莱塔",
        "白芷"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "散华",
        "穗穗",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "散华",
        "维里奈",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "散华",
        "莉莉",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "散华",
        "莫宁",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "景燃",
        "莫宁",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "景燃",
        "莫宁",
        "露帕"
      ],
      "dps": 7.012,
      "main": "景燃",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "秧秧·玄翎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "穗穗",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "绯雪",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "绯雪",
        "莉莉"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "绯雪",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "维里奈",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "莉莉",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "洛瑟菈",
        "莫宁",
        "西格莉卡"
      ],
      "dps": 7.012,
      "main": "西格莉卡",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "漂泊者·衍射",
        "白芷",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "漂泊者·导电",
        "秧秧·玄翎",
        "穗穗"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "漂泊者·导电",
        "穗穗",
        "绯雪"
      ],
      "dps": 7.012,
      "main": "绯雪",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0",
      "weak": false
    },
    {
      "members": [
        "漂泊者·衍射",
        "维里奈",
        "菲比"
      ],
      "dps": 7.012,
      "main": "菲比",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "灯灯",
        "珂莱塔",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "琳奈",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "维里奈",
        "达妮娅"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "莫宁",
        "达妮娅"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "莫宁",
        "长离"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "莫宁",
        "露帕"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "爱弥斯",
        "达妮娅",
        "露帕"
      ],
      "dps": 7.012,
      "main": "爱弥斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "珂莱塔",
        "琳奈",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "珂莱塔",
        "琳奈",
        "莫宁"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "珂莱塔",
        "穗穗",
        "长离"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "珂莱塔",
        "维里奈",
        "长离"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "珂莱塔",
        "莉莉",
        "长离"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "珂莱塔",
        "莫宁",
        "长离"
      ],
      "dps": 7.012,
      "main": "珂莱塔",
      "source": "rules2默认4000分",
      "conf": "default",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "相里要",
        "维里奈"
      ],
      "dps": 7.012,
      "main": "相里要",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "相里要",
        "莫宁"
      ],
      "dps": 7,
      "main": "相里要",
      "source": "人工录入 相琳莫 ~7w",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "维里奈",
        "锁暝"
      ],
      "dps": 7.012,
      "main": "锁暝",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "莫宁",
        "锁暝"
      ],
      "dps": 7.012,
      "main": "锁暝",
      "source": "wuwawiki默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "琳奈",
        "莫宁",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "白芷",
        "秧秧",
        "长离"
      ],
      "dps": 7.012,
      "main": "长离",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T3",
      "weak": false
    },
    {
      "members": [
        "白芷",
        "菲比",
        "赞妮"
      ],
      "dps": 7.012,
      "main": "赞妮",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "秧秧·玄翎",
        "维里奈",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "秧秧·玄翎",
        "莫宁",
        "莫特斐"
      ],
      "dps": 7.012,
      "main": "秧秧·玄翎",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "维里奈",
        "菲比",
        "赞妮"
      ],
      "dps": 7.012,
      "main": "赞妮",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "维里奈",
        "达妮娅",
        "陆·赫斯"
      ],
      "dps": 7.012,
      "main": "陆·赫斯",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T0.5",
      "weak": false
    },
    {
      "members": [
        "莫宁",
        "莫特斐",
        "露西"
      ],
      "dps": 7.012,
      "main": "露西",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T1",
      "weak": false
    },
    {
      "members": [
        "莫宁",
        "菲比",
        "赞妮"
      ],
      "dps": 7.012,
      "main": "赞妮",
      "source": "wuwawiki同定位替代默认4000分",
      "conf": "default",
      "tier": "T2",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "夏空",
        "尤诺"
      ],
      "dps": 7,
      "main": "夏空",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "守岸人",
        "尤诺"
      ],
      "dps": 7,
      "main": "夏空",
      "source": "猫眼石 BV1tnpszWEr6 标题 7w俱乐部",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "穗穗"
      ],
      "dps": 7,
      "main": "夏空",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "莉莉"
      ],
      "dps": 7,
      "main": "夏空",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "夏空",
        "尤诺",
        "莫宁"
      ],
      "dps": 7,
      "main": "夏空",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "守岸人",
        "菲比",
        "赞妮"
      ],
      "dps": 7,
      "main": "赞妮",
      "source": "猫眼石 BV1gKCtBNEg9 标题 7wdps",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "千咲",
        "嘉贝莉娜",
        "洛瑟菈"
      ],
      "dps": 6.83,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "嘉贝莉娜",
        "洛瑟菈"
      ],
      "dps": 6.83,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "洛瑟菈",
        "穗穗"
      ],
      "dps": 6.83,
      "main": "嘉贝莉娜",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "嘉贝莉娜",
        "洛瑟菈",
        "维里奈"
      ],
      "dps": 6.83,
      "main": "嘉贝莉娜",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "维里奈",
        "长离",
        "露帕"
      ],
      "dps": 6.08,
      "main": "长离",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": true
    },
    {
      "members": [
        "守岸人",
        "琳奈",
        "相里要"
      ],
      "dps": 6,
      "main": "相里要",
      "source": "猫眼石 BV1E5BCBjE59 标题 6w主C",
      "conf": "high",
      "weak": true
    },
    {
      "members": [
        "洛瑟菈",
        "白芷",
        "绯雪"
      ],
      "dps": 5.5,
      "main": "绯雪",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": true
    },
    {
      "members": [
        "今汐",
        "心",
        "莫宁"
      ],
      "dps": 4.61,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": true
    },
    {
      "members": [
        "守岸人",
        "散华",
        "锁暝"
      ],
      "dps": 9.07,
      "main": "锁暝",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "散华",
        "莉莉",
        "锁暝"
      ],
      "dps": 9.07,
      "main": "锁暝",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "布兰特",
        "莉莉",
        "露帕"
      ],
      "dps": 8,
      "main": "露帕",
      "source": "rules2_core_measured_pair",
      "conf": "normal",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "心",
        "桃祈"
      ],
      "dps": 7.01,
      "main": "心",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": false
    },
    {
      "members": [
        "卜灵",
        "桃祈",
        "珂莱塔"
      ],
      "dps": 4.63,
      "main": "珂莱塔",
      "source": "wuwacalc主C0+1",
      "conf": "high",
      "weak": true
    }
  ],
  "default_team_score": 4000,
  "default_team_dps_wan": 7.012,
  "buffs": {
    "43": {
      "icon": "/Game/Aki/UI/UIResources/Common/Image/IconAttribute/T_Iconpropertyredattack_UI.T_Iconpropertyredattack_UI",
      "name": "通用强化",
      "desc": "敌人受到伤害最终提升{0}，敌人受到共鸣技能伤害最终提升{1}。",
      "param": [
        "20%",
        "20%"
      ]
    },
    "44": {
      "icon": "/Game/Aki/UI/UIResources/Common/Image/IconAttribute/T_Iconpropertyredcrit_UI.T_Iconpropertyredcrit_UI",
      "name": "谐度破坏强化",
      "desc": "角色附加谐度·偏移状态时，全队伤害最终提升{0}，持续30秒；\n角色附加恒谐·偏移状态时，全队伤害最终提升{1}，自身伤害最终提升{2}，持续{3}秒；\n角色附加震谐·偏移时，伤害最终提升{4}，持续30秒。",
      "param": [
        "25%",
        "20%",
        "30%",
        "30",
        "30%"
      ]
    },
    "45": {
      "icon": "/Game/Aki/UI/UIResources/Common/Image/IconAttribute/T_Iconpropertyredphysics_UI.T_Iconpropertyredphysics_UI",
      "name": "基础伤害强化",
      "desc": "角色获得护盾时，伤害最终提升{0}，持续{1}秒；\n声骸技能伤害最终提升{2}；\n角色响应同奏时，造成伤害最终提升{3}，持续{4}秒。",
      "param": [
        "25%",
        "2",
        "65%",
        "25%",
        "30"
      ]
    },
    "46": {
      "icon": "/Game/Aki/UI/UIResources/Common/Image/IconAttribute/T_Iconpropertyredhot_UI.T_Iconpropertyredhot_UI",
      "name": "异常效应强化",
      "desc": "角色附加异常效应时，使目标受到伤害最终提升{0}，持续30秒。敌人受到的聚爆效应伤害最终提升{1}。",
      "param": [
        "25%",
        "80%"
      ]
    }
  },
  "team_env": {
    "千咲|秧秧·玄翎|穗穗": [
      0.1246,
      0.8472,
      0.0282,
      0.0093,
      0.0243,
      0,
      1
    ],
    "心|莉莉|锁暝": [
      0.7785,
      0.0195,
      0.202,
      0.6616,
      0.0325,
      0,
      1
    ],
    "千咲|心|锁暝": [
      0.0544,
      0.7679,
      0.1777,
      0.6872,
      0.0262,
      0,
      1
    ],
    "守岸人|心|锁暝": [
      0.021,
      0.7693,
      0.2097,
      0.6442,
      0.0248,
      0,
      1
    ],
    "心|穗穗|锁暝": [
      0.7679,
      0.0544,
      0.1777,
      0.6872,
      0.0262,
      0,
      1
    ],
    "心|莫宁|锁暝": [
      0.735,
      0.0522,
      0.2129,
      0.7205,
      0.033,
      0,
      1
    ],
    "清宵|莫宁|达妮娅": [
      0.8429,
      0.0283,
      0.1288,
      0.0106,
      0.0401,
      0,
      1
    ],
    "琳奈|穗穗|绯雪": [
      0.0717,
      0.0603,
      0.868,
      0.035,
      0.0059,
      0,
      1
    ],
    "洛瑟菈|穗穗|绯雪": [
      0.169,
      0.0377,
      0.7933,
      0.0682,
      0.0328,
      0,
      1
    ],
    "卜灵|心|锁暝": [
      0.0112,
      0.803,
      0.1858,
      0.6872,
      0.0262,
      0,
      1
    ],
    "爱弥斯|穗穗|达妮娅": [
      0.7178,
      0.0447,
      0.2375,
      0.0275,
      0.0275,
      0.2415,
      1
    ],
    "秧秧·玄翎|穗穗|莫特斐": [
      0.902,
      0.0231,
      0.0749,
      0.0123,
      0.025,
      0,
      1
    ],
    "仇远|莉莉|西格莉卡": [
      0.0983,
      0.0256,
      0.8761,
      0.0051,
      0.8475,
      0,
      1
    ],
    "清宵|琳奈|莫宁": [
      0.8157,
      0.1569,
      0.0274,
      0.0106,
      0.0401,
      0,
      1
    ],
    "卜灵|尤诺|景燃": [
      0.0545,
      0.1316,
      0.8139,
      0.0274,
      0.0196,
      0,
      1
    ],
    "守岸人|尤诺|景燃": [
      0.0212,
      0.1362,
      0.8426,
      0.0274,
      0.0196,
      0,
      1
    ],
    "尤诺|景燃|穗穗": [
      0.1316,
      0.8139,
      0.0545,
      0.0274,
      0.0196,
      0,
      1
    ],
    "尤诺|景燃|莉莉": [
      0.1316,
      0.8139,
      0.0545,
      0.0274,
      0.0196,
      0,
      1
    ],
    "丽贝卡|千咲|露西": [
      0.2647,
      0.0607,
      0.6746,
      0.0203,
      0.016,
      0,
      1
    ],
    "丽贝卡|卜灵|露西": [
      0.2647,
      0.0607,
      0.6746,
      0.0203,
      0.016,
      0,
      1
    ],
    "丽贝卡|穗穗|露西": [
      0.2647,
      0.0607,
      0.6746,
      0.0203,
      0.016,
      0,
      1
    ],
    "丽贝卡|莉莉|露西": [
      0.2647,
      0.0607,
      0.6746,
      0.0203,
      0.016,
      0,
      1
    ],
    "丽贝卡|莫宁|露西": [
      0.2061,
      0.0381,
      0.7558,
      0.0289,
      0.0272,
      0,
      1
    ],
    "爱弥斯|琳奈|莫宁": [
      0.7717,
      0.1893,
      0.039,
      0.0156,
      0.0265,
      0,
      1
    ],
    "莫宁|达妮娅|陆·赫斯": [
      0.0388,
      0.158,
      0.8032,
      0.0091,
      0.0141,
      0,
      1
    ],
    "千咲|卡提希娅|夏空": [
      0.1065,
      0.6643,
      0.2293,
      0.0765,
      0.0336,
      0,
      1
    ],
    "琳奈|绯雪|莫宁": [
      0.0746,
      0.9032,
      0.0222,
      0.035,
      0.0059,
      0,
      1
    ],
    "千咲|爱弥斯|达妮娅": [
      0.131,
      0.6344,
      0.2346,
      0.0275,
      0.022,
      0.2899,
      1
    ],
    "心|漂泊者·导电|穗穗": [
      0.8197,
      0.156,
      0.0242,
      0.6635,
      0.011,
      0,
      1
    ],
    "仇远|卜灵|西格莉卡": [
      0.0922,
      0.0544,
      0.8534,
      0.0033,
      0.8443,
      0,
      1
    ],
    "仇远|守岸人|西格莉卡": [
      0.0956,
      0.0193,
      0.8851,
      0.0033,
      0.8443,
      0,
      1
    ],
    "仇远|穗穗|西格莉卡": [
      0.0922,
      0.0544,
      0.8534,
      0.0033,
      0.8443,
      0,
      1
    ],
    "嘉贝莉娜|达妮娅|露帕": [
      0.6894,
      0.1598,
      0.1508,
      0.0368,
      0.3981,
      0.0135,
      1
    ],
    "散华|穗穗|锁暝": [
      0.0578,
      0.0549,
      0.8873,
      0.0316,
      0.0293,
      0,
      1
    ],
    "嘉贝莉娜|莫宁|露帕": [
      0.7708,
      0.0435,
      0.1858,
      0.0326,
      0.4223,
      0,
      1
    ],
    "仇远|维里奈|西格莉卡": [
      0.1086,
      0.0063,
      0.8851,
      0.0012,
      0.848,
      0,
      1
    ],
    "卜灵|漂泊者·衍射|菲比": [
      0.0551,
      0.0634,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2874
    ],
    "漂泊者·衍射|穗穗|菲比": [
      0.0634,
      0.0551,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2874
    ],
    "漂泊者·衍射|莉莉|菲比": [
      0.0634,
      0.0551,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2939
    ],
    "漂泊者·衍射|莫宁|菲比": [
      0.0656,
      0.0217,
      0.9126,
      0.0521,
      0.0195,
      0,
      1.2982
    ],
    "漂泊者·衍射|菲比|赞妮": [
      0.0909,
      0.072,
      0.8372,
      0.0736,
      0.0175,
      0,
      1.1158
    ],
    "卜灵|嘉贝莉娜|露帕": [
      0.0848,
      0.6851,
      0.2301,
      0.0387,
      0.2816,
      0,
      1
    ],
    "嘉贝莉娜|穗穗|露帕": [
      0.6851,
      0.0848,
      0.2301,
      0.0387,
      0.2816,
      0,
      1
    ],
    "嘉贝莉娜|长离|露帕": [
      0.5596,
      0.2537,
      0.1867,
      0.1853,
      0.3044,
      0,
      1.0634
    ],
    "千咲|心|穗穗": [
      0.1541,
      0.8128,
      0.0331,
      0.5879,
      0.0023,
      0,
      1
    ],
    "嘉贝莉娜|莫特斐|露帕": [
      0.721,
      0.1271,
      0.1518,
      0.0505,
      0.2049,
      0,
      1
    ],
    "仇远|卜灵|嘉贝莉娜": [
      0.042,
      0.0534,
      0.9046,
      0.0003,
      0.6849,
      0,
      1
    ],
    "仇远|嘉贝莉娜|穗穗": [
      0.042,
      0.9046,
      0.0534,
      0.0003,
      0.6849,
      0,
      1
    ],
    "仇远|嘉贝莉娜|露帕": [
      0.0756,
      0.8063,
      0.1181,
      0.009,
      0.6928,
      0,
      1
    ],
    "卡提希娅|夏空|漂泊者·气动": [
      0.816,
      0.103,
      0.0809,
      0.0874,
      0.0194,
      0,
      1
    ],
    "丽贝卡|守岸人|露西": [
      0.2803,
      0.0057,
      0.7141,
      0.0203,
      0.016,
      0,
      1
    ],
    "今汐|守岸人|心": [
      0.4545,
      0.0274,
      0.518,
      0.784,
      0.0232,
      0,
      1.1136
    ],
    "千咲|尤诺|琳奈": [
      0.2219,
      0.2219,
      0.5561,
      0.0309,
      0.0337,
      0,
      1
    ],
    "卜灵|尤诺|琳奈": [
      0.2219,
      0.2219,
      0.5561,
      0.0309,
      0.0337,
      0,
      1
    ],
    "尤诺|琳奈|穗穗": [
      0.2219,
      0.5561,
      0.2219,
      0.0309,
      0.0337,
      0,
      1
    ],
    "尤诺|琳奈|维里奈": [
      0.2754,
      0.69,
      0.0347,
      0.0309,
      0.0337,
      0,
      1
    ],
    "尤诺|琳奈|莉莉": [
      0.2219,
      0.5561,
      0.2219,
      0.0309,
      0.0337,
      0,
      1
    ],
    "千咲|秧秧·玄翎|莫特斐": [
      0.1073,
      0.8367,
      0.056,
      0.0108,
      0.0334,
      0,
      1
    ],
    "守岸人|尤诺|琳奈": [
      0.2219,
      0.2219,
      0.5561,
      0.0309,
      0.0337,
      0,
      1
    ],
    "坎特蕾拉|弗洛洛|莫宁": [
      0.1364,
      0.8361,
      0.0274,
      0.3805,
      0.4118,
      0,
      1.0341
    ],
    "千咲|卜灵|心": [
      0.1487,
      0.021,
      0.8304,
      0.5687,
      0.0014,
      0,
      1
    ],
    "千咲|心|漂泊者·导电": [
      0.0488,
      0.7869,
      0.1643,
      0.6262,
      0.0116,
      0,
      1
    ],
    "卜灵|景燃|莫特斐": [
      0.0552,
      0.8365,
      0.1083,
      0.0377,
      0.0159,
      0,
      1
    ],
    "守岸人|景燃|莫特斐": [
      0.028,
      0.8605,
      0.1114,
      0.0377,
      0.0159,
      0,
      1
    ],
    "景燃|穗穗|莫特斐": [
      0.8365,
      0.0552,
      0.1083,
      0.0377,
      0.0159,
      0,
      1
    ],
    "景燃|维里奈|莫特斐": [
      0.8365,
      0.0552,
      0.1083,
      0.0377,
      0.0159,
      0,
      1
    ],
    "景燃|莉莉|莫特斐": [
      0.8365,
      0.0552,
      0.1083,
      0.0377,
      0.0159,
      0,
      1
    ],
    "卜灵|布兰特|露帕": [
      0.2266,
      0.2266,
      0.5467,
      0.0821,
      0.0124,
      0,
      1.0567
    ],
    "嘉贝莉娜|布兰特|露帕": [
      0.4578,
      0.3884,
      0.1538,
      0.0387,
      0.2816,
      0,
      1.0971
    ],
    "奥古斯塔|守岸人|尤诺": [
      0.7867,
      0.0325,
      0.1807,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|尤诺|穗穗": [
      0.7681,
      0.1764,
      0.0554,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|尤诺|莉莉": [
      0.7681,
      0.1764,
      0.0554,
      0.0643,
      0.028,
      0,
      1
    ],
    "布兰特|穗穗|露帕": [
      0.2266,
      0.2266,
      0.5467,
      0.0821,
      0.0124,
      0,
      1.0567
    ],
    "卜灵|长离|露帕": [
      0.0406,
      0.4797,
      0.4797,
      0.425,
      0.0156,
      0,
      1.1199
    ],
    "穗穗|长离|露帕": [
      0.0406,
      0.4797,
      0.4797,
      0.425,
      0.0156,
      0,
      1.1199
    ],
    "莉莉|长离|露帕": [
      0.0406,
      0.4797,
      0.4797,
      0.425,
      0.0156,
      0,
      1.1199
    ],
    "莫特斐|长离|露帕": [
      0.4643,
      0.0714,
      0.4643,
      0.413,
      0.0292,
      0,
      1.0179
    ],
    "仇远|卜灵|弗洛洛": [
      0.172,
      0.0543,
      0.7737,
      0.396,
      0.4203,
      0,
      1
    ],
    "仇远|守岸人|弗洛洛": [
      0.1804,
      0.0081,
      0.8116,
      0.396,
      0.4203,
      0,
      1
    ],
    "仇远|弗洛洛|穗穗": [
      0.172,
      0.7737,
      0.0543,
      0.396,
      0.4203,
      0,
      1
    ],
    "仇远|弗洛洛|莉莉": [
      0.172,
      0.7737,
      0.0543,
      0.396,
      0.4203,
      0,
      1
    ],
    "仇远|弗洛洛|莫宁": [
      0.1366,
      0.8326,
      0.0308,
      0.3928,
      0.4482,
      0,
      1
    ],
    "今汐|卜灵|心": [
      0.4072,
      0.0116,
      0.5812,
      0.8086,
      0.0102,
      0,
      1.1018
    ],
    "卜灵|心|漂泊者·导电": [
      0.0147,
      0.8288,
      0.1565,
      0.6879,
      0.0104,
      0,
      1
    ],
    "卜灵|心|灯灯": [
      0.0192,
      0.9195,
      0.0613,
      0.6989,
      0.0215,
      0,
      1
    ],
    "莫宁|长离|露帕": [
      0.0407,
      0.4797,
      0.4797,
      0.3952,
      0,
      0,
      1.1199
    ],
    "丽贝卡|千咲|秧秧·玄翎": [
      0.1406,
      0.0976,
      0.7617,
      0.0108,
      0.0334,
      0,
      1
    ],
    "丽贝卡|奥古斯塔|守岸人": [
      0.1589,
      0.8077,
      0.0334,
      0.0643,
      0.028,
      0,
      1
    ],
    "丽贝卡|守岸人|景燃": [
      0.1484,
      0.0269,
      0.8247,
      0.0377,
      0.0159,
      0,
      1
    ],
    "丽贝卡|守岸人|秧秧·玄翎": [
      0.2131,
      0.0223,
      0.7646,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "丽贝卡|景燃|莫宁": [
      0.1461,
      0.8269,
      0.0271,
      0.0236,
      0.0068,
      0,
      1
    ],
    "丽贝卡|秧秧·玄翎|穗穗": [
      0.1428,
      0.8357,
      0.0214,
      0.0123,
      0.025,
      0,
      1
    ],
    "丽贝卡|秧秧·玄翎|维里奈": [
      0.2153,
      0.7728,
      0.0119,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "丽贝卡|秧秧·玄翎|莫宁": [
      0.2101,
      0.7541,
      0.0357,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "丽贝卡|维里奈|露西": [
      0.2647,
      0.0607,
      0.6746,
      0.0203,
      0.016,
      0,
      1
    ],
    "仇远|嘉贝莉娜|守岸人": [
      0.0438,
      0.943,
      0.0132,
      0.0003,
      0.6849,
      0,
      1
    ],
    "仇远|嘉贝莉娜|维里奈": [
      0.042,
      0.9046,
      0.0534,
      0.0003,
      0.6849,
      0,
      1
    ],
    "仇远|嘉贝莉娜|莉莉": [
      0.042,
      0.9046,
      0.0534,
      0.0003,
      0.6849,
      0,
      1
    ],
    "仇远|嘉贝莉娜|莫宁": [
      0.042,
      0.9046,
      0.0534,
      0.0003,
      0.6849,
      0,
      1
    ],
    "仇远|坎特蕾拉|弗洛洛": [
      0.172,
      0.0543,
      0.7737,
      0.396,
      0.4203,
      0,
      1.0136
    ],
    "仇远|弗洛洛|维里奈": [
      0.172,
      0.7737,
      0.0543,
      0.396,
      0.4203,
      0,
      1
    ],
    "仇远|弗洛洛|西格莉卡": [
      0.058,
      0.4047,
      0.5373,
      0.0033,
      0.8443,
      0,
      1
    ],
    "仇远|心|莉莉": [
      0.1611,
      0.8184,
      0.0205,
      0.6616,
      0.0325,
      0,
      1
    ],
    "仇远|洛瑟菈|西格莉卡": [
      0.0843,
      0.1356,
      0.7801,
      0.0033,
      0.8443,
      0,
      1
    ],
    "仇远|莫宁|西格莉卡": [
      0.0922,
      0.0544,
      0.8534,
      0.0033,
      0.8443,
      0,
      1
    ],
    "今汐|卜灵|吟霖": [
      0.8012,
      0.0139,
      0.1849,
      0.8086,
      0.0102,
      0,
      1.2505
    ],
    "今汐|卜灵|坎特蕾拉": [
      0.9075,
      0.0157,
      0.0768,
      0.8086,
      0.0102,
      0,
      1.2461
    ],
    "今汐|卜灵|布兰特": [
      0.9075,
      0.0157,
      0.0768,
      0.8086,
      0.0102,
      0,
      1.2461
    ],
    "今汐|卜灵|弗洛洛": [
      0.4957,
      0.0086,
      0.4957,
      0.8086,
      0.0102,
      0,
      1.1239
    ],
    "今汐|卜灵|折枝": [
      0.6588,
      0.0572,
      0.284,
      0.4883,
      0.0151,
      0,
      1.311
    ],
    "今汐|吟霖|守岸人": [
      0.7374,
      0.1745,
      0.0881,
      0.4883,
      0.0151,
      0,
      1.252
    ],
    "今汐|吟霖|穗穗": [
      0.7836,
      0.1808,
      0.0356,
      0.5528,
      0.1334,
      0,
      1.2439
    ],
    "今汐|吟霖|维里奈": [
      0.8041,
      0.1856,
      0.0104,
      0.5528,
      0.1334,
      0,
      1.2501
    ],
    "今汐|吟霖|莉莉": [
      0.7936,
      0.1831,
      0.0233,
      0.5528,
      0.1334,
      0,
      1.2469
    ],
    "今汐|吟霖|莫宁": [
      0.7768,
      0.1793,
      0.044,
      0.7205,
      0.033,
      0,
      1.2537
    ],
    "今汐|坎特蕾拉|守岸人": [
      0.829,
      0.0719,
      0.0991,
      0.4883,
      0.0151,
      0,
      1.2252
    ],
    "今汐|坎特蕾拉|折枝": [
      0.6588,
      0.0572,
      0.284,
      0.4883,
      0.0151,
      0,
      1.3263
    ],
    "今汐|坎特蕾拉|维里奈": [
      0.8609,
      0.128,
      0.0111,
      0.5528,
      0.1334,
      0,
      1.2472
    ],
    "今汐|坎特蕾拉|莫宁": [
      0.8763,
      0.0741,
      0.0496,
      0.7205,
      0.033,
      0,
      1.2376
    ],
    "今汐|守岸人|弗洛洛": [
      0.49,
      0.02,
      0.49,
      0.784,
      0.0232,
      0,
      1.1225
    ],
    "今汐|守岸人|折枝": [
      0.6449,
      0.0771,
      0.278,
      0.4883,
      0.0151,
      0,
      1.306
    ],
    "今汐|守岸人|莫特斐": [
      0.7374,
      0.0881,
      0.1745,
      0.4883,
      0.0151,
      0,
      1.1844
    ],
    "今汐|弗洛洛|穗穗": [
      0.4889,
      0.4889,
      0.0222,
      0.5528,
      0.1334,
      0,
      1.1222
    ],
    "今汐|弗洛洛|维里奈": [
      0.4968,
      0.4968,
      0.0064,
      0.5528,
      0.1334,
      0,
      1.1242
    ],
    "今汐|弗洛洛|莉莉": [
      0.4928,
      0.4928,
      0.0144,
      0.5528,
      0.1334,
      0,
      1.1232
    ],
    "今汐|弗洛洛|莫宁": [
      0.4862,
      0.4862,
      0.0275,
      0.7205,
      0.033,
      0,
      1.1216
    ],
    "今汐|心|穗穗": [
      0.3895,
      0.556,
      0.0545,
      0.8086,
      0.0102,
      0,
      1.0974
    ],
    "今汐|心|维里奈": [
      0.4416,
      0.5033,
      0.0551,
      0.784,
      0.0232,
      0,
      1.1104
    ],
    "今汐|心|莉莉": [
      0.4542,
      0.5325,
      0.0133,
      0.6616,
      0.0325,
      0,
      1.1135
    ],
    "今汐|折枝|白芷": [
      0.6588,
      0.284,
      0.0572,
      0.4883,
      0.0151,
      0,
      1.311
    ],
    "今汐|折枝|穗穗": [
      0.6588,
      0.284,
      0.0572,
      0.4883,
      0.0151,
      0,
      1.311
    ],
    "今汐|折枝|维里奈": [
      0.6588,
      0.284,
      0.0572,
      0.4883,
      0.0151,
      0,
      1.311
    ],
    "今汐|折枝|莉莉": [
      0.6588,
      0.284,
      0.0572,
      0.4883,
      0.0151,
      0,
      1.311
    ],
    "今汐|折枝|莫宁": [
      0.6588,
      0.284,
      0.0572,
      0.4883,
      0.0151,
      0,
      1.311
    ],
    "今汐|维里奈|莫特斐": [
      0.8041,
      0.0104,
      0.1856,
      0.5528,
      0.1334,
      0,
      1.201
    ],
    "千咲|卡提希娅|散华": [
      0.1128,
      0.7037,
      0.1835,
      0.0765,
      0.0336,
      0,
      1
    ],
    "千咲|夏空|忌炎": [
      0.1263,
      0.1638,
      0.7099,
      0.0352,
      0.1283,
      0.0002,
      1.1775
    ],
    "千咲|夏空|秧秧·玄翎": [
      0.0976,
      0.1406,
      0.7617,
      0.0108,
      0.0334,
      0,
      1
    ],
    "千咲|守岸人|秧秧·玄翎": [
      0.1212,
      0.0551,
      0.8237,
      0.0093,
      0.0243,
      0,
      1
    ],
    "千咲|守岸人|绯雪": [
      0.0909,
      0.0501,
      0.859,
      0.4259,
      0.0152,
      0,
      1
    ],
    "千咲|弗洛洛|秧秧·玄翎": [
      0.0665,
      0.4149,
      0.5187,
      0.0108,
      0.0334,
      0,
      1
    ],
    "千咲|散华|陆·赫斯": [
      0.0643,
      0.1754,
      0.7602,
      0.0137,
      0.0228,
      0,
      1
    ],
    "千咲|洛瑟菈|绯雪": [
      0.0774,
      0.1621,
      0.7606,
      0.0682,
      0.0328,
      0,
      1
    ],
    "千咲|洛瑟菈|西格莉卡": [
      0.0539,
      0.1175,
      0.8286,
      0.0057,
      0.9371,
      0,
      1
    ],
    "千咲|漂泊者·导电|爱弥斯": [
      0.1333,
      0.2211,
      0.6456,
      0.0275,
      0.022,
      0.2899,
      1
    ],
    "千咲|漂泊者·导电|秧秧·玄翎": [
      0.1106,
      0.1373,
      0.752,
      0.0093,
      0.0243,
      0,
      1
    ],
    "千咲|漂泊者·衍射|菲比": [
      0.0551,
      0.0634,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2874
    ],
    "千咲|爱弥斯|琳奈": [
      0.1333,
      0.6456,
      0.2211,
      0.0275,
      0.022,
      0.2899,
      1
    ],
    "千咲|琳奈|绯雪": [
      0.0603,
      0.0717,
      0.868,
      0.035,
      0.0059,
      0,
      1
    ],
    "千咲|秧秧·玄翎|莫宁": [
      0.1212,
      0.8237,
      0.0551,
      0.0093,
      0.0243,
      0,
      1
    ],
    "千咲|穗穗|绯雪": [
      0.0885,
      0.0414,
      0.8702,
      0.0682,
      0.0328,
      0,
      1
    ],
    "千咲|菲比|赞妮": [
      0.0345,
      0.0582,
      0.9072,
      0.062,
      0.0077,
      0,
      1.1093
    ],
    "卜灵|坎特蕾拉|弗洛洛": [
      0.0082,
      0.0541,
      0.9377,
      0.7245,
      0.2007,
      0,
      1.0135
    ],
    "卜灵|夏空|尤诺": [
      0.0724,
      0.8553,
      0.0724,
      0.0564,
      0.0143,
      0,
      1
    ],
    "卜灵|夏空|忌炎": [
      0.0643,
      0.1754,
      0.7602,
      0.0352,
      0.1283,
      0.0002,
      1.1901
    ],
    "卜灵|奥古斯塔|尤诺": [
      0.0554,
      0.7681,
      0.1764,
      0.0643,
      0.028,
      0,
      1
    ],
    "卜灵|奥古斯塔|莫特斐": [
      0.07,
      0.827,
      0.1031,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "卜灵|尤诺|忌炎": [
      0.0536,
      0.1243,
      0.8221,
      0.0793,
      0.0106,
      0,
      1.2055
    ],
    "卜灵|布兰特|散华": [
      0.0724,
      0.0724,
      0.8553,
      0.0137,
      0.0228,
      0,
      1.0181
    ],
    "卜灵|布兰特|长离": [
      0.0203,
      0.0764,
      0.9032,
      0.5528,
      0.1334,
      0,
      1.2449
    ],
    "卜灵|忌炎|莫特斐": [
      0.07,
      0.827,
      0.1031,
      0.0352,
      0.1283,
      0.0002,
      1.2067
    ],
    "卜灵|折枝|珂莱塔": [
      0.015,
      0.1484,
      0.8366,
      0.7633,
      0.0244,
      0,
      1.3807
    ],
    "卜灵|散华|椿": [
      0.0643,
      0.1754,
      0.7602,
      0.0137,
      0.0228,
      0,
      1.1901
    ],
    "卜灵|散华|漂泊者·湮灭": [
      0.0551,
      0.1702,
      0.7747,
      0.1885,
      0.0589,
      0,
      1
    ],
    "卜灵|散华|锁暝": [
      0.0549,
      0.0578,
      0.8873,
      0.0316,
      0.0293,
      0,
      1
    ],
    "卜灵|散华|陆·赫斯": [
      0.0643,
      0.1754,
      0.7602,
      0.0137,
      0.0228,
      0,
      1
    ],
    "卜灵|洛瑟菈|西格莉卡": [
      0.0539,
      0.1175,
      0.8286,
      0.0057,
      0.9371,
      0,
      1
    ],
    "卜灵|爱弥斯|达妮娅": [
      0.078,
      0.7237,
      0.1983,
      0.0221,
      0.0223,
      0.2993,
      1
    ],
    "卜灵|珂莱塔|长离": [
      0.0158,
      0.8801,
      0.1041,
      0.7633,
      0.0244,
      0,
      1.2461
    ],
    "卜灵|达妮娅|陆·赫斯": [
      0.0595,
      0.1546,
      0.7859,
      0.0091,
      0.0141,
      0,
      1
    ],
    "卡卡罗|吟霖|守岸人": [
      0.8137,
      0.1279,
      0.0584,
      0.2013,
      0.0134,
      0,
      1.1054
    ],
    "卡卡罗|吟霖|白芷": [
      0.8137,
      0.1279,
      0.0584,
      0.2013,
      0.0134,
      0,
      1.1054
    ],
    "卡卡罗|吟霖|维里奈": [
      0.8519,
      0.1339,
      0.0143,
      0.2013,
      0.0134,
      0,
      1.1066
    ],
    "卡卡罗|守岸人|散华": [
      0.8989,
      0.0419,
      0.0593,
      0.18,
      0.025,
      0,
      1
    ],
    "卡卡罗|守岸人|琳奈": [
      0.8313,
      0.0387,
      0.1299,
      0.18,
      0.025,
      0,
      1
    ],
    "卡卡罗|琳奈|维里奈": [
      0.8246,
      0.1615,
      0.0138,
      0.2013,
      0.0134,
      0,
      1
    ],
    "卡卡罗|琳奈|莫宁": [
      0.7979,
      0.1247,
      0.0774,
      0.18,
      0.025,
      0,
      1
    ],
    "卡卡罗|秧秧|维里奈": [
      0.8246,
      0.1615,
      0.0138,
      0.2013,
      0.0134,
      0,
      1
    ],
    "卡提希娅|夏空|守岸人": [
      0.823,
      0.1134,
      0.0636,
      0.0411,
      0.0174,
      0,
      1
    ],
    "卡提希娅|夏空|穗穗": [
      0.8592,
      0.1184,
      0.0224,
      0.0411,
      0.0174,
      0,
      1
    ],
    "卡提希娅|夏空|维里奈": [
      0.6941,
      0.2396,
      0.0663,
      0.0765,
      0.0336,
      0,
      1
    ],
    "卡提希娅|守岸人|散华": [
      0.7602,
      0.0643,
      0.1754,
      0.0564,
      0.0143,
      0,
      1
    ],
    "卡提希娅|散华|漂泊者·气动": [
      0.7563,
      0.1687,
      0.075,
      0.0874,
      0.0194,
      0,
      1
    ],
    "吟霖|奥古斯塔|守岸人": [
      0.1589,
      0.8077,
      0.0334,
      0.0643,
      0.028,
      0,
      1.062
    ],
    "嘉贝莉娜|守岸人|弗洛洛": [
      0.584,
      0.0082,
      0.4078,
      0.0003,
      0.6849,
      0,
      1
    ],
    "嘉贝莉娜|守岸人|洛瑟菈": [
      0.8322,
      0.0545,
      0.1133,
      0.0195,
      0.7086,
      0,
      1
    ],
    "嘉贝莉娜|守岸人|莫特斐": [
      0.7968,
      0.0627,
      0.1405,
      0.0505,
      0.2049,
      0,
      1
    ],
    "嘉贝莉娜|守岸人|露帕": [
      0.6851,
      0.0848,
      0.2301,
      0.0387,
      0.2816,
      0,
      1
    ],
    "嘉贝莉娜|尤诺|布兰特": [
      0.5071,
      0.0627,
      0.4302,
      0.0387,
      0.2816,
      0,
      1.1075
    ],
    "嘉贝莉娜|布兰特|莫特斐": [
      0.4575,
      0.3881,
      0.1544,
      0.0387,
      0.2816,
      0,
      1.097
    ],
    "嘉贝莉娜|洛瑟菈|莉莉": [
      0.8322,
      0.1133,
      0.0545,
      0.0195,
      0.7086,
      0,
      1
    ],
    "嘉贝莉娜|洛瑟菈|莫宁": [
      0.8322,
      0.1133,
      0.0545,
      0.0195,
      0.7086,
      0,
      1
    ],
    "嘉贝莉娜|琳奈|莫宁": [
      0.7957,
      0.1595,
      0.0449,
      0.0326,
      0.4223,
      0,
      1
    ],
    "嘉贝莉娜|维里奈|露帕": [
      0.6851,
      0.0848,
      0.2301,
      0.0387,
      0.2816,
      0,
      1
    ],
    "嘉贝莉娜|莉莉|露帕": [
      0.6851,
      0.0848,
      0.2301,
      0.0387,
      0.2816,
      0,
      1
    ],
    "坎特蕾拉|守岸人|弗洛洛": [
      0.0984,
      0.0535,
      0.848,
      0.4161,
      0.4378,
      0,
      1.0246
    ],
    "坎特蕾拉|守岸人|珂莱塔": [
      0.0748,
      0.0412,
      0.884,
      0.4259,
      0.0152,
      0,
      1.2397
    ],
    "坎特蕾拉|弗洛洛|洛可可": [
      0.0703,
      0.9067,
      0.023,
      0.3796,
      0.5043,
      0,
      1.1244
    ],
    "坎特蕾拉|弗洛洛|洛瑟菈": [
      0.0623,
      0.8032,
      0.1345,
      0.3796,
      0.5043,
      0,
      1.0156
    ],
    "坎特蕾拉|弗洛洛|维里奈": [
      0.0541,
      0.9373,
      0.0086,
      0.7245,
      0.2007,
      0,
      1.0135
    ],
    "夏空|奥古斯塔|尤诺": [
      0.1379,
      0.701,
      0.161,
      0.0643,
      0.028,
      0,
      1
    ],
    "夏空|守岸人|忌炎": [
      0.1497,
      0.0084,
      0.8419,
      0.0793,
      0.0106,
      0,
      1.2105
    ],
    "夏空|尤诺|忌炎": [
      0.1338,
      0.1138,
      0.7524,
      0.0793,
      0.0106,
      0,
      1.1881
    ],
    "夏空|尤诺|漂泊者·气动": [
      0.8423,
      0.0713,
      0.0864,
      0.0874,
      0.0194,
      0,
      1
    ],
    "夏空|尤诺|琳奈": [
      0.7602,
      0.0643,
      0.1754,
      0.0564,
      0.0143,
      0,
      1
    ],
    "夏空|尤诺|维里奈": [
      0.8553,
      0.0724,
      0.0724,
      0.0564,
      0.0143,
      0,
      1
    ],
    "夏空|忌炎|穗穗": [
      0.1817,
      0.7876,
      0.0307,
      0.0352,
      0.1283,
      0.0002,
      1.1969
    ],
    "夏空|忌炎|维里奈": [
      0.1852,
      0.8025,
      0.0123,
      0.0352,
      0.1283,
      0.0002,
      1.2006
    ],
    "夏空|忌炎|莉莉": [
      0.1754,
      0.7602,
      0.0643,
      0.0352,
      0.1283,
      0.0002,
      1.1901
    ],
    "夏空|忌炎|莫宁": [
      0.1806,
      0.7824,
      0.0371,
      0.0352,
      0.1283,
      0.0002,
      1.1956
    ],
    "奥古斯塔|守岸人|弗洛洛": [
      0.528,
      0.0218,
      0.4502,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|守岸人|琳奈": [
      0.8077,
      0.0334,
      0.1589,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|守岸人|莫特斐": [
      0.8077,
      0.0334,
      0.1589,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|尤诺|维里奈": [
      0.7681,
      0.1764,
      0.0554,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|尤诺|莫宁": [
      0.7681,
      0.1764,
      0.0554,
      0.0643,
      0.028,
      0,
      1
    ],
    "奥古斯塔|白芷|莫特斐": [
      0.827,
      0.07,
      0.1031,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "奥古斯塔|穗穗|莫特斐": [
      0.8594,
      0.0335,
      0.1071,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "奥古斯塔|维里奈|莫特斐": [
      0.8772,
      0.0135,
      0.1093,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "奥古斯塔|莉莉|莫特斐": [
      0.827,
      0.07,
      0.1031,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "奥古斯塔|莫宁|莫特斐": [
      0.8533,
      0.0404,
      0.1063,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "守岸人|安可|散华": [
      0.0352,
      0.7839,
      0.1809,
      0.0137,
      0.0228,
      0,
      1
    ],
    "守岸人|尤诺|忌炎": [
      0.0086,
      0.1303,
      0.8612,
      0.0793,
      0.0106,
      0,
      1.2153
    ],
    "守岸人|尤诺|露西": [
      0.0072,
      0.082,
      0.9108,
      0.0203,
      0.016,
      0,
      1
    ],
    "守岸人|布兰特|景燃": [
      0.023,
      0.0613,
      0.9157,
      0.0274,
      0.0196,
      0,
      1.0153
    ],
    "守岸人|布兰特|珂莱塔": [
      0.0412,
      0.0748,
      0.884,
      0.4259,
      0.0152,
      0,
      1.2397
    ],
    "守岸人|布兰特|长离": [
      0.033,
      0.0754,
      0.8915,
      0.5528,
      0.1334,
      0,
      1.2417
    ],
    "守岸人|弗洛洛|秧秧·玄翎": [
      0.0144,
      0.4928,
      0.4928,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "守岸人|心|漂泊者·导电": [
      0.0618,
      0.7891,
      0.149,
      0.6879,
      0.0104,
      0,
      1
    ],
    "守岸人|忌炎|散华": [
      0.0084,
      0.8419,
      0.1497,
      0.0793,
      0.0106,
      0,
      1.2105
    ],
    "守岸人|忌炎|莫特斐": [
      0.0084,
      0.8419,
      0.1497,
      0.0793,
      0.0106,
      0,
      1.2105
    ],
    "守岸人|折枝|珂莱塔": [
      0.0365,
      0.1807,
      0.7829,
      0.4259,
      0.0152,
      0,
      1.3105
    ],
    "守岸人|散华|椿": [
      0.0344,
      0.1537,
      0.8118,
      0.0178,
      0.0482,
      0,
      1.203
    ],
    "守岸人|散华|漂泊者·湮灭": [
      0.0551,
      0.1702,
      0.7747,
      0.1885,
      0.0589,
      0,
      1
    ],
    "守岸人|散华|珂莱塔": [
      0.0365,
      0.1807,
      0.7829,
      0.4259,
      0.0152,
      0,
      1.1957
    ],
    "守岸人|散华|陆·赫斯": [
      0.0352,
      0.1809,
      0.7839,
      0.0137,
      0.0228,
      0,
      1
    ],
    "守岸人|景燃|露帕": [
      0.018,
      0.5518,
      0.4303,
      0.0377,
      0.0159,
      0,
      1
    ],
    "守岸人|洛瑟菈|绯雪": [
      0.0556,
      0.1367,
      0.8076,
      0.1153,
      0.0377,
      0,
      1
    ],
    "守岸人|洛瑟菈|西格莉卡": [
      0.0539,
      0.1175,
      0.8286,
      0.0057,
      0.9371,
      0,
      1
    ],
    "守岸人|漂泊者·湮灭|秧秧": [
      0.0373,
      0.7628,
      0.1998,
      0.2137,
      0.0523,
      0,
      1
    ],
    "守岸人|漂泊者·衍射|菲比": [
      0.0551,
      0.0634,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2939
    ],
    "守岸人|灯灯|珂莱塔": [
      0.0388,
      0.1282,
      0.833,
      0.4259,
      0.0152,
      0,
      1.2083
    ],
    "守岸人|爱弥斯|琳奈": [
      0.0732,
      0.7442,
      0.1826,
      0.0156,
      0.0265,
      0,
      1
    ],
    "守岸人|爱弥斯|达妮娅": [
      0.078,
      0.7237,
      0.1983,
      0.0221,
      0.0223,
      0.2993,
      1
    ],
    "守岸人|珂莱塔|琳奈": [
      0.0365,
      0.7829,
      0.1807,
      0.4259,
      0.0152,
      0,
      1.1957
    ],
    "守岸人|珂莱塔|秧秧": [
      0.0365,
      0.7829,
      0.1807,
      0.4259,
      0.0152,
      0,
      1.1957
    ],
    "守岸人|珂莱塔|长离": [
      0.0388,
      0.833,
      0.1282,
      0.4259,
      0.0152,
      0,
      1.2403
    ],
    "守岸人|琳奈|西格莉卡": [
      0.0183,
      0.1454,
      0.8364,
      0.0033,
      0.8443,
      0,
      1
    ],
    "守岸人|琳奈|锁暝": [
      0.0233,
      0.141,
      0.8357,
      0.0316,
      0.0293,
      0,
      1
    ],
    "守岸人|相里要|长离": [
      0.0388,
      0.833,
      0.1282,
      0.18,
      0.025,
      0,
      1.2403
    ],
    "守岸人|秧秧·玄翎|莫特斐": [
      0.0547,
      0.8728,
      0.0725,
      0.0123,
      0.025,
      0,
      1
    ],
    "守岸人|莫特斐|露西": [
      0.0063,
      0.1958,
      0.7979,
      0.0203,
      0.016,
      0,
      1
    ],
    "守岸人|达妮娅|陆·赫斯": [
      0.0595,
      0.1546,
      0.7859,
      0.0091,
      0.0141,
      0,
      1
    ],
    "守岸人|长离|露帕": [
      0.0406,
      0.4797,
      0.4797,
      0.425,
      0.0156,
      0,
      1.1199
    ],
    "安可|布兰特|露帕": [
      0.4797,
      0.0406,
      0.4797,
      0.0137,
      0.0228,
      0,
      1.0101
    ],
    "安可|散华|维里奈": [
      0.7602,
      0.1754,
      0.0643,
      0.0137,
      0.0228,
      0,
      1
    ],
    "安可|莫宁|露帕": [
      0.4867,
      0.0266,
      0.4867,
      0.0137,
      0.0228,
      0,
      1
    ],
    "安可|长离|露帕": [
      0.4643,
      0.0714,
      0.4643,
      0.0137,
      0.0228,
      0,
      1.0179
    ],
    "尤诺|布兰特|景燃": [
      0.1316,
      0.0545,
      0.8139,
      0.0274,
      0.0196,
      0,
      1.0136
    ],
    "尤诺|忌炎|穗穗": [
      0.1243,
      0.8221,
      0.0536,
      0.0793,
      0.0106,
      0,
      1.2055
    ],
    "尤诺|忌炎|维里奈": [
      0.1243,
      0.8221,
      0.0536,
      0.0793,
      0.0106,
      0,
      1.2055
    ],
    "尤诺|忌炎|莉莉": [
      0.1243,
      0.8221,
      0.0536,
      0.0793,
      0.0106,
      0,
      1.2055
    ],
    "尤诺|忌炎|莫宁": [
      0.1243,
      0.8221,
      0.0536,
      0.0793,
      0.0106,
      0,
      1.2055
    ],
    "尤诺|景燃|维里奈": [
      0.1316,
      0.8139,
      0.0545,
      0.0274,
      0.0196,
      0,
      1
    ],
    "尤诺|景燃|莫宁": [
      0.1184,
      0.8536,
      0.028,
      0.0236,
      0.0068,
      0,
      1
    ],
    "尤诺|景燃|露帕": [
      0.0828,
      0.512,
      0.4052,
      0.0274,
      0.0196,
      0,
      1
    ],
    "尤诺|琳奈|莫宁": [
      0.2219,
      0.5561,
      0.2219,
      0.0309,
      0.0337,
      0,
      1
    ],
    "尤诺|秧秧·玄翎|穗穗": [
      0.0609,
      0.9089,
      0.0303,
      0.0093,
      0.0243,
      0,
      1
    ],
    "尤诺|维里奈|露西": [
      0.1866,
      0.0123,
      0.801,
      0.0352,
      0.1283,
      0.0002,
      1
    ],
    "尤诺|莫宁|露西": [
      0.0904,
      0.0437,
      0.8659,
      0.0289,
      0.0272,
      0,
      1
    ],
    "布兰特|散华|穗穗": [
      0.0724,
      0.8553,
      0.0724,
      0.0137,
      0.0228,
      0,
      1.0181
    ],
    "布兰特|散华|长离": [
      0.0687,
      0.119,
      0.8122,
      0.5528,
      0.1334,
      0,
      1.2202
    ],
    "布兰特|景燃|露帕": [
      0.3188,
      0.5495,
      0.1318,
      0.0352,
      0.1283,
      0.0002,
      1.0797
    ],
    "布兰特|爱弥斯|露帕": [
      0.0406,
      0.4797,
      0.4797,
      0.0187,
      0.0168,
      0.3389,
      1.0101
    ],
    "布兰特|白芷|长离": [
      0.0724,
      0.0724,
      0.8553,
      0.5528,
      0.1334,
      0,
      1.2319
    ],
    "布兰特|维里奈|长离": [
      0.0764,
      0.0207,
      0.9029,
      0.425,
      0.0156,
      0,
      1.2448
    ],
    "布兰特|莫宁|长离": [
      0.0724,
      0.0725,
      0.8551,
      0.3952,
      0,
      0,
      1.2319
    ],
    "布兰特|长离|露帕": [
      0.0406,
      0.4797,
      0.4797,
      0.425,
      0.0156,
      0,
      1.1301
    ],
    "弗洛洛|秧秧·玄翎|穗穗": [
      0.4193,
      0.5662,
      0.0145,
      0.0123,
      0.025,
      0,
      1
    ],
    "弗洛洛|莫宁|露西": [
      0.5402,
      0.0221,
      0.4378,
      0.0289,
      0.0272,
      0,
      1
    ],
    "心|洛瑟菈|莉莉": [
      0.8184,
      0.1611,
      0.0205,
      0.6616,
      0.0325,
      0,
      1
    ],
    "心|琳奈|穗穗": [
      0.7903,
      0.1775,
      0.0322,
      0.5879,
      0.0023,
      0,
      1
    ],
    "心|维里奈|锁暝": [
      0.751,
      0.0542,
      0.1948,
      0.6616,
      0.0325,
      0,
      1
    ],
    "忌炎|漂泊者·气动|莫特斐": [
      0.6885,
      0.2257,
      0.0858,
      0.0352,
      0.1283,
      0.0002,
      1.1721
    ],
    "忌炎|白芷|莫特斐": [
      0.827,
      0.07,
      0.1031,
      0.0352,
      0.1283,
      0.0002,
      1.2067
    ],
    "忌炎|穗穗|莫特斐": [
      0.8594,
      0.0335,
      0.1071,
      0.0352,
      0.1283,
      0.0002,
      1.2149
    ],
    "忌炎|维里奈|莫特斐": [
      0.8772,
      0.0135,
      0.1093,
      0.0352,
      0.1283,
      0.0002,
      1.2193
    ],
    "忌炎|莉莉|莫特斐": [
      0.827,
      0.07,
      0.1031,
      0.0352,
      0.1283,
      0.0002,
      1.2067
    ],
    "忌炎|莫宁|莫特斐": [
      0.8533,
      0.0404,
      0.1063,
      0.0352,
      0.1283,
      0.0002,
      1.2133
    ],
    "折枝|珂莱塔|白芷": [
      0.2793,
      0.6644,
      0.0562,
      0.5528,
      0.1334,
      0,
      1.3233
    ],
    "折枝|珂莱塔|维里奈": [
      0.2933,
      0.6977,
      0.009,
      0.5528,
      0.1334,
      0,
      1.3353
    ],
    "折枝|珂莱塔|莫宁": [
      0.2903,
      0.6906,
      0.019,
      0.5528,
      0.1334,
      0,
      1.3328
    ],
    "折枝|穗穗|绯雪": [
      0.2093,
      0.0359,
      0.7548,
      0.0682,
      0.0328,
      0,
      1.0525
    ],
    "散华|椿|白芷": [
      0.1754,
      0.7602,
      0.0643,
      0.0137,
      0.0228,
      0,
      1.1901
    ],
    "散华|椿|穗穗": [
      0.1754,
      0.7602,
      0.0643,
      0.0137,
      0.0228,
      0,
      1.1901
    ],
    "散华|椿|维里奈": [
      0.1754,
      0.7602,
      0.0643,
      0.0137,
      0.0228,
      0,
      1.1901
    ],
    "散华|椿|莉莉": [
      0.1754,
      0.7602,
      0.0643,
      0.0137,
      0.0228,
      0,
      1.1901
    ],
    "散华|椿|莫宁": [
      0.1795,
      0.7779,
      0.0426,
      0.0137,
      0.0228,
      0,
      1.1945
    ],
    "散华|漂泊者·湮灭|白芷": [
      0.1702,
      0.7747,
      0.0551,
      0.1885,
      0.0589,
      0,
      1
    ],
    "散华|漂泊者·湮灭|维里奈": [
      0.1785,
      0.8122,
      0.0093,
      0.1885,
      0.0589,
      0,
      1
    ],
    "散华|珂莱塔|白芷": [
      0.119,
      0.8122,
      0.0687,
      0.5528,
      0.1334,
      0,
      1.2031
    ],
    "散华|穗穗|陆·赫斯": [
      0.1754,
      0.0643,
      0.7602,
      0.0137,
      0.0228,
      0,
      1
    ],
    "散华|维里奈|陆·赫斯": [
      0.1754,
      0.0643,
      0.7602,
      0.0137,
      0.0228,
      0,
      1
    ],
    "散华|莉莉|陆·赫斯": [
      0.1754,
      0.0643,
      0.7602,
      0.0137,
      0.0228,
      0,
      1
    ],
    "散华|莫宁|陆·赫斯": [
      0.1647,
      0.0385,
      0.7969,
      0.0091,
      0.0141,
      0,
      1
    ],
    "景燃|莫宁|莫特斐": [
      0.8365,
      0.0552,
      0.1083,
      0.0377,
      0.0159,
      0,
      1
    ],
    "景燃|莫宁|露帕": [
      0.5561,
      0.0182,
      0.4257,
      0.0236,
      0.0068,
      0,
      1
    ],
    "洛瑟菈|秧秧·玄翎|穗穗": [
      0.1428,
      0.8357,
      0.0214,
      0.0123,
      0.025,
      0,
      1
    ],
    "洛瑟菈|穗穗|西格莉卡": [
      0.1175,
      0.0539,
      0.8286,
      0.0057,
      0.9371,
      0,
      1
    ],
    "洛瑟菈|绯雪|维里奈": [
      0.1367,
      0.8076,
      0.0556,
      0.1153,
      0.0377,
      0,
      1
    ],
    "洛瑟菈|绯雪|莉莉": [
      0.1367,
      0.8076,
      0.0556,
      0.1153,
      0.0377,
      0,
      1
    ],
    "洛瑟菈|绯雪|莫宁": [
      0.1605,
      0.8322,
      0.0073,
      0.0465,
      0.0199,
      0,
      1
    ],
    "洛瑟菈|维里奈|西格莉卡": [
      0.1175,
      0.0539,
      0.8286,
      0.0057,
      0.9371,
      0,
      1
    ],
    "洛瑟菈|莉莉|西格莉卡": [
      0.1207,
      0.0282,
      0.8511,
      0.0057,
      0.9371,
      0,
      1
    ],
    "洛瑟菈|莫宁|西格莉卡": [
      0.1175,
      0.0539,
      0.8286,
      0.0057,
      0.9371,
      0,
      1
    ],
    "漂泊者·衍射|白芷|菲比": [
      0.0634,
      0.0551,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2874
    ],
    "漂泊者·导电|秧秧·玄翎|穗穗": [
      0.1502,
      0.8224,
      0.0274,
      0.0093,
      0.0243,
      0,
      1
    ],
    "漂泊者·导电|穗穗|绯雪": [
      0.2093,
      0.0359,
      0.7548,
      0.0682,
      0.0328,
      0,
      1
    ],
    "漂泊者·衍射|维里奈|菲比": [
      0.0634,
      0.0551,
      0.8815,
      0.0521,
      0.0195,
      0,
      1.2939
    ],
    "灯灯|珂莱塔|维里奈": [
      0.0748,
      0.9134,
      0.0118,
      0.5528,
      0.1334,
      0,
      1.2283
    ],
    "爱弥斯|琳奈|维里奈": [
      0.7442,
      0.1826,
      0.0732,
      0.0156,
      0.0265,
      0,
      1
    ],
    "爱弥斯|维里奈|达妮娅": [
      0.6687,
      0.084,
      0.2473,
      0.0275,
      0.022,
      0.2899,
      1
    ],
    "爱弥斯|莫宁|达妮娅": [
      0.7582,
      0.0383,
      0.2035,
      0.0156,
      0.0265,
      0,
      1
    ],
    "爱弥斯|莫宁|长离": [
      0.8134,
      0.0411,
      0.1455,
      0.0156,
      0.0265,
      0,
      1.0364
    ],
    "爱弥斯|莫宁|露帕": [
      0.4518,
      0.0228,
      0.5254,
      0.0156,
      0.0265,
      0,
      1
    ],
    "爱弥斯|达妮娅|露帕": [
      0.3504,
      0.1296,
      0.5201,
      0.0275,
      0.022,
      0.2899,
      1
    ],
    "珂莱塔|琳奈|维里奈": [
      0.8041,
      0.1856,
      0.0104,
      0.5528,
      0.1334,
      0,
      1.201
    ],
    "珂莱塔|琳奈|莫宁": [
      0.7947,
      0.1834,
      0.0219,
      0.5528,
      0.1334,
      0,
      1.1987
    ],
    "珂莱塔|穗穗|长离": [
      0.8339,
      0.0378,
      0.1283,
      0.5528,
      0.1334,
      0,
      1.2405
    ],
    "珂莱塔|维里奈|长离": [
      0.8571,
      0.0111,
      0.1319,
      0.5528,
      0.1334,
      0,
      1.2472
    ],
    "珂莱塔|莉莉|长离": [
      0.8452,
      0.0248,
      0.13,
      0.5528,
      0.1334,
      0,
      1.2438
    ],
    "珂莱塔|莫宁|长离": [
      0.8465,
      0.0233,
      0.1302,
      0.5528,
      0.1334,
      0,
      1.2442
    ],
    "琳奈|相里要|维里奈": [
      0.1337,
      0.8556,
      0.0107,
      0.18,
      0.025,
      0,
      1.2139
    ],
    "琳奈|相里要|莫宁": [
      0.1247,
      0.7979,
      0.0774,
      0.18,
      0.025,
      0,
      1.1995
    ],
    "琳奈|维里奈|锁暝": [
      0.1856,
      0.0104,
      0.8041,
      0.5528,
      0.1334,
      0,
      1
    ],
    "琳奈|莫宁|锁暝": [
      0.1834,
      0.0219,
      0.7947,
      0.5528,
      0.1334,
      0,
      1
    ],
    "琳奈|莫宁|陆·赫斯": [
      0.1647,
      0.0385,
      0.7969,
      0.0091,
      0.0141,
      0,
      1
    ],
    "白芷|秧秧|长离": [
      0.0643,
      0.1754,
      0.7602,
      0.5528,
      0.1334,
      0,
      1.1901
    ],
    "白芷|菲比|赞妮": [
      0.0548,
      0.0666,
      0.8786,
      0.0198,
      0.0093,
      0,
      1.1091
    ],
    "秧秧·玄翎|维里奈|莫特斐": [
      0.8814,
      0.0597,
      0.059,
      0.0108,
      0.0334,
      0,
      1
    ],
    "秧秧·玄翎|莫宁|莫特斐": [
      0.8728,
      0.0547,
      0.0725,
      0.0123,
      0.025,
      0,
      1
    ],
    "维里奈|菲比|赞妮": [
      0.0552,
      0.0618,
      0.883,
      0.0409,
      0.0085,
      0,
      1.1136
    ],
    "维里奈|达妮娅|陆·赫斯": [
      0.0595,
      0.1546,
      0.7859,
      0.0091,
      0.0141,
      0,
      1
    ],
    "莫宁|莫特斐|露西": [
      0.0378,
      0.2133,
      0.749,
      0.0289,
      0.0272,
      0,
      1
    ],
    "莫宁|菲比|赞妮": [
      0.0548,
      0.0666,
      0.8786,
      0.0198,
      0.0093,
      0,
      1.1091
    ],
    "千咲|夏空|尤诺": [
      0.1157,
      0.8153,
      0.069,
      0.0765,
      0.0336,
      0,
      1
    ],
    "夏空|守岸人|尤诺": [
      0.8553,
      0.0724,
      0.0724,
      0.0564,
      0.0143,
      0,
      1
    ],
    "夏空|尤诺|穗穗": [
      0.8983,
      0.076,
      0.0256,
      0.0411,
      0.0174,
      0,
      1
    ],
    "夏空|尤诺|莉莉": [
      0.8553,
      0.0724,
      0.0724,
      0.0564,
      0.0143,
      0,
      1
    ],
    "夏空|尤诺|莫宁": [
      0.821,
      0.0695,
      0.1095,
      0.0129,
      0.0316,
      0,
      1
    ],
    "守岸人|菲比|赞妮": [
      0.0276,
      0.0685,
      0.9038,
      0.0198,
      0.0093,
      0,
      1.1151
    ],
    "千咲|嘉贝莉娜|洛瑟菈": [
      0.0545,
      0.8322,
      0.1133,
      0.0195,
      0.7086,
      0,
      1
    ],
    "卜灵|嘉贝莉娜|洛瑟菈": [
      0.0545,
      0.8322,
      0.1133,
      0.0195,
      0.7086,
      0,
      1
    ],
    "嘉贝莉娜|洛瑟菈|穗穗": [
      0.8322,
      0.1133,
      0.0545,
      0.0195,
      0.7086,
      0,
      1
    ],
    "嘉贝莉娜|洛瑟菈|维里奈": [
      0.8738,
      0.1189,
      0.0073,
      0.0195,
      0.7086,
      0,
      1
    ],
    "维里奈|长离|露帕": [
      0.0113,
      0.4943,
      0.4943,
      0.425,
      0.0156,
      0,
      1.1236
    ],
    "守岸人|琳奈|相里要": [
      0.0387,
      0.1299,
      0.8313,
      0.18,
      0.025,
      0,
      1.2078
    ],
    "洛瑟菈|白芷|绯雪": [
      0.1419,
      0.0199,
      0.8382,
      0.1153,
      0.0377,
      0,
      1
    ],
    "今汐|心|莫宁": [
      0.4453,
      0.5179,
      0.0368,
      0.7205,
      0.033,
      0,
      1.1113
    ],
    "守岸人|散华|锁暝": [
      0.0256,
      0.0596,
      0.9149,
      0.0316,
      0.0293,
      0,
      1
    ],
    "散华|莉莉|锁暝": [
      0.0578,
      0.0549,
      0.8873,
      0.0316,
      0.0293,
      0,
      1
    ],
    "布兰特|莉莉|露帕": [
      0.2266,
      0.2266,
      0.5467,
      0.0821,
      0.0124,
      0,
      1.0567
    ],
    "卜灵|心|桃祈": [
      0.017,
      0.9604,
      0.0226,
      0.7067,
      0.0185,
      0,
      1
    ],
    "卜灵|桃祈|珂莱塔": [
      0.0166,
      0.0575,
      0.926,
      0.7633,
      0.0244,
      0,
      1.2315
    ]
  },
  "res_rules": {
    "normal": 0.2,
    "high": 0.4,
    "ignore": 0.85,
    "note": "wuwacalc高抗40%/普通20%，无视后按0.85近似；高抗与普通数值均为当前材料口径（见 ENVIRONMENT.md）"
  },
  "waves_note": "RAW.waves 只含 nt20 R1（195-199）；R2/R3(200-209) 暂未建模，当前模拟按 R1 五波、每队 120 秒三队接力；详见 ENVIRONMENT.md",
  "next_only_supports": [
    "露帕",
    "长离",
    "莫特斐",
    "折枝",
    "吟霖",
    "散华",
    "洛可可",
    "坎特蕾拉",
    "弗洛洛",
    "桃祈",
    "灯灯",
    "布兰特",
    "尤诺",
    "仇远",
    "琳奈",
    "锁暝",
    "丽贝卡",
    "露西",
    "奥古斯塔",
    "达妮娅",
    "白芷",
    "穗穗"
  ],
  "default_buff_id": "43",
  "min_team_score": 3500,
  "min_team_dps_wan": 6.135
};
  return { DRAFT_STEPS, RAW };
});
