import { PanelCard, PanelFailure, PanelFooterBar, PanelPowerBadge, PanelShell, SectionTitle, ThemeContext } from "./_panelShared.js";
import * as React from "react";

//#region src/img/views/PowerComparisonReport.tsx
const num = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const fmt = (value) => num.format(Math.abs(value) < .005 ? 0 : value);
const diff = (value, unit = "") => Math.abs(value) < .005 ? "—" : `${value > 0 ? "+" : ""}${fmt(value)}${unit}`;
const leaderColor = (tokens, value) => Math.abs(value) < .005 ? tokens.inkLight : value > 0 ? tokens.green : tokens.cinnabar;
const numeric = {
	fontFamily: "tttgbnumber, monospace",
	fontVariantNumeric: "tabular-nums"
};
function Player({ data, self }) {
	const T = React.useContext(ThemeContext);
	return /* @__PURE__ */ React.createElement("div", {
		className: "flex min-w-0 flex-col items-start gap-1 px-[12px] py-[10px]",
		style: { background: T.headerBg }
	}, /* @__PURE__ */ React.createElement("span", {
		className: "text-[13px]",
		style: { color: T.inkLight }
	}, self ? "我" : "对方", " · UID ", data.uid), /* @__PURE__ */ React.createElement("strong", {
		className: "text-[22px] leading-tight",
		style: {
			color: T.inkDark,
			overflowWrap: "anywhere"
		}
	}, data.name), /* @__PURE__ */ React.createElement("span", {
		className: "rounded px-2 py-[2px] text-[14px] font-bold",
		style: {
			background: T.cinnabar,
			color: "#fff"
		}
	}, data.realm), /* @__PURE__ */ React.createElement("div", { className: "mt-[4px] max-w-full" }, /* @__PURE__ */ React.createElement(PanelPowerBadge, { value: fmt(data.power) })));
}
function Section({ title, children }) {
	return /* @__PURE__ */ React.createElement(PanelCard, null, /* @__PURE__ */ React.createElement(SectionTitle, { title }), children);
}
function Note({ children }) {
	const T = React.useContext(ThemeContext);
	return /* @__PURE__ */ React.createElement("p", {
		className: "m-0 px-[14px] py-2 text-left text-[13px] leading-relaxed",
		style: { color: T.inkMid }
	}, children);
}
function ComparisonTable({ rows, shares = false }) {
	const T = React.useContext(ThemeContext);
	const cell = {
		padding: "6px",
		borderBottom: `1px solid ${T.divider}`,
		textAlign: "right",
		overflowWrap: "anywhere"
	};
	const firstCell = {
		...cell,
		paddingLeft: 13,
		textAlign: "left",
		color: T.inkMid,
		width: "36%"
	};
	const edgeCell = {
		...cell,
		paddingRight: 13,
		borderLeft: `1px solid ${T.divider}`
	};
	return /* @__PURE__ */ React.createElement("table", { style: {
		width: "100%",
		borderCollapse: "collapse",
		tableLayout: "fixed",
		color: T.inkDark
	} }, /* @__PURE__ */ React.createElement("thead", { style: {
		color: T.inkLight,
		background: T.zebraRow,
		fontSize: 13
	} }, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", {
		style: firstCell,
		scope: "col"
	}, shares ? "来源" : "项目"), /* @__PURE__ */ React.createElement("th", {
		style: cell,
		scope: "col"
	}, "我"), /* @__PURE__ */ React.createElement("th", {
		style: cell,
		scope: "col"
	}, "对方"), /* @__PURE__ */ React.createElement("th", {
		style: edgeCell,
		scope: "col"
	}, "我 − 对方"))), /* @__PURE__ */ React.createElement("tbody", null, rows.map((row) => /* @__PURE__ */ React.createElement("tr", {
		key: row.label,
		className: "text-[15px]"
	}, /* @__PURE__ */ React.createElement("td", { style: firstCell }, row.label), /* @__PURE__ */ React.createElement("td", { style: {
		...cell,
		...numeric
	} }, fmt(row.self), row.unit, shares && /* @__PURE__ */ React.createElement("span", {
		className: "block text-[12px]",
		style: { color: T.inkLight }
	}, fmt(row.selfShare), "%")), /* @__PURE__ */ React.createElement("td", { style: {
		...cell,
		...numeric
	} }, fmt(row.target), row.unit, shares && /* @__PURE__ */ React.createElement("span", {
		className: "block text-[12px]",
		style: { color: T.inkLight }
	}, fmt(row.targetShare), "%")), /* @__PURE__ */ React.createElement("td", { style: {
		...edgeCell,
		...numeric,
		color: leaderColor(T, row.delta),
		fontWeight: 700
	} }, diff(row.delta))))));
}
function ReportContent({ data }) {
	const T = React.useContext(ThemeContext);
	const power = data.powerDelta === 0 ? "两人战力相同" : `${data.powerDelta > 0 ? "我" : "对方"}领先 ${fmt(Math.abs(data.powerDelta))} 战力`;
	const maxDriver = Math.max(1, ...data.drivers.map((row) => Math.abs(row.delta)));
	return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(PanelCard, { margin: "12px 12px 0" }, /* @__PURE__ */ React.createElement(SectionTitle, {
		title: "战力对比",
		extra: power
	}), /* @__PURE__ */ React.createElement("div", {
		className: "grid grid-cols-2 gap-px text-left",
		style: { background: T.divider }
	}, /* @__PURE__ */ React.createElement(Player, {
		data: data.self,
		self: true
	}), /* @__PURE__ */ React.createElement(Player, { data: data.target }))), data.drivers.length > 0 && /* @__PURE__ */ React.createElement(Section, { title: "战力差在哪" }, data.drivers.map((row) => /* @__PURE__ */ React.createElement("div", {
		key: row.label,
		className: "px-[14px] py-2 text-left",
		style: { borderBottom: `1px solid ${T.divider}` }
	}, /* @__PURE__ */ React.createElement("div", { className: "flex items-center gap-2 text-[15px]" }, /* @__PURE__ */ React.createElement("strong", {
		className: "min-w-[82px]",
		style: { color: T.inkDark }
	}, row.label), /* @__PURE__ */ React.createElement("div", {
		className: "h-[6px] flex-1 overflow-hidden rounded",
		style: { background: T.warmTagBg }
	}, /* @__PURE__ */ React.createElement("div", {
		className: "h-full rounded",
		style: {
			width: `${Math.abs(row.delta) * 100 / maxDriver}%`,
			background: leaderColor(T, row.delta)
		}
	})), /* @__PURE__ */ React.createElement("strong", {
		className: "text-right",
		style: {
			color: leaderColor(T, row.delta),
			...numeric
		}
	}, row.delta > 0 ? "我" : "对方", "多 ", fmt(Math.abs(row.delta)), " 战力")), row.facts.length > 0 && /* @__PURE__ */ React.createElement("div", {
		className: "mt-1 flex flex-wrap gap-x-[10px] gap-y-[2px] text-[13px]",
		style: { color: T.inkMid }
	}, row.facts.map((fact) => /* @__PURE__ */ React.createElement("span", { key: fact.label }, fact.label, " ", fmt(fact.self), fact.unit, " / ", fmt(fact.target), fact.unit)))))), data.matchup.length > 0 && /* @__PURE__ */ React.createElement(Section, { title: "双方互打时" }, /* @__PURE__ */ React.createElement(ComparisonTable, { rows: data.matchup }), /* @__PURE__ */ React.createElement(Note, null, "按开战面板和境界算。技能、临场增益和灵宠会影响胜负。")), /* @__PURE__ */ React.createElement(Section, { title: "战斗属性" }, /* @__PURE__ */ React.createElement(ComparisonTable, { rows: data.panel }), /* @__PURE__ */ React.createElement(Note, null, "百分比项目的差值以百分点表示，按原数值计算。")), /* @__PURE__ */ React.createElement(Section, { title: "战力构成（折算）" }, /* @__PURE__ */ React.createElement(ComparisonTable, {
		rows: data.sources,
		shares: true
	}), /* @__PURE__ */ React.createElement(Note, null, "占比按各自总战力计算。叠加收益分摊到各项，同一项放进不同配装会算出不同的战力贡献。")), /* @__PURE__ */ React.createElement(Section, { title: "实际养成" }, data.swaps.length > 0 && /* @__PURE__ */ React.createElement("div", {
		className: "px-[14px] py-2 text-left text-[14px]",
		style: {
			background: T.warmTagBg,
			color: T.inkMid
		}
	}, /* @__PURE__ */ React.createElement("strong", { style: { color: T.inkDark } }, "保持我的配装，只换对方的一项数值"), data.swaps.map((swap) => /* @__PURE__ */ React.createElement("div", { key: swap.label }, "换成对方的", swap.label, "，我", /* @__PURE__ */ React.createElement("strong", { style: { color: leaderColor(T, swap.powerDelta) } }, swap.powerDelta === 0 ? "的战力不变" : `${swap.powerDelta > 0 ? "会多" : "会少"} ${fmt(Math.abs(swap.powerDelta))} 战力`)))), /* @__PURE__ */ React.createElement(ComparisonTable, { rows: data.training })), /* @__PURE__ */ React.createElement("div", { className: "mt-[10px]" }, /* @__PURE__ */ React.createElement(PanelFooterBar, { text: "/战力对比 UID · /我的资料" })));
}
function PowerComparisonReport({ data }) {
	if (!data) return /* @__PURE__ */ React.createElement(PanelFailure, null);
	return /* @__PURE__ */ React.createElement(PanelShell, null, /* @__PURE__ */ React.createElement(ReportContent, { data }));
}

//#endregion
export { PowerComparisonReport as default };