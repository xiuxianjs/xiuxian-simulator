import SpringReport from "./SpringReport.js";
import * as React from "react";

//#region src/img/views/SpringScroll.tsx
function Lantern({ x, y, lit }) {
	return /* @__PURE__ */ React.createElement("g", { transform: `translate(${x} ${y})` }, /* @__PURE__ */ React.createElement("path", {
		d: "M0 -120 V-21 M0 21 V40",
		stroke: "#f5cb85",
		strokeWidth: "2"
	}), lit && /* @__PURE__ */ React.createElement("circle", {
		r: "55",
		fill: "url(#glow)"
	}), /* @__PURE__ */ React.createElement("ellipse", {
		rx: "22",
		ry: "24",
		fill: lit ? "url(#silk)" : "#213e50",
		stroke: lit ? "#ffdc81" : "#84969b",
		strokeWidth: "1.5"
	}), /* @__PURE__ */ React.createElement("ellipse", {
		rx: "11",
		ry: "24",
		fill: "none",
		stroke: lit ? "#ffe895" : "#84969b",
		strokeWidth: "1.3"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M-11 -22 H11 M-11 22 H11",
		stroke: "#e4b373",
		strokeWidth: "6"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M-3 32 V46 M0 32 V48 M3 32 V46",
		stroke: "#c63d26",
		strokeWidth: "2"
	}));
}
function SpringScroll({ data }) {
	if (data.art === "report") return /* @__PURE__ */ React.createElement(SpringReport, {
		lines: data.lines,
		title: data.title ?? "2026 · 修仙年报"
	});
	const street = data.art === "street";
	const motif = street ? "三夜留影" : "九灯迎春";
	const frame = data.lines.find((x) => x.startsWith("画框："));
	const plum = frame?.includes("梅枝");
	const market = frame?.includes("灯市");
	const style = data.lines[0] ?? "";
	const accent = plum ? "#f5a5a0" : market ? "#ffbb54" : "#c9e7ef";
	const color = "#f9d494";
	const isLit = (i) => street || Boolean(data.lamps & 1 << i);
	const lines = data.lines.filter((s) => !s.startsWith("说明：")).flatMap((line) => {
		if (!street || line.length <= 21) return [line];
		const chunks = [];
		let row = "";
		for (const label of line.split(" · ")) {
			if (row && row.length + label.length + 3 > 21) {
				chunks.push(row);
				row = "";
			}
			row += (row ? " · " : "") + label;
		}
		return [...chunks, row];
	});
	const compact = lines.length > 8 || street;
	const details = lines.map((line, i) => {
		const fontSize = Math.min(compact ? 23 : 26, Math.floor(520 / Math.max(1, line.length)));
		return /* @__PURE__ */ React.createElement("div", {
			key: i,
			style: {
				fontSize,
				lineHeight: compact ? "37px" : "46px",
				color: street && /^\d/.test(line) ? color : "#fff1d3"
			}
		}, line);
	});
	return /* @__PURE__ */ React.createElement("html", null, /* @__PURE__ */ React.createElement("body", { style: { margin: 0 } }, /* @__PURE__ */ React.createElement("div", {
		id: "root",
		style: {
			background: "#0b2537",
			width: 720,
			height: 980,
			position: "relative",
			overflow: "hidden",
			fontFamily: "Songti SC, Noto Serif CJK SC, serif"
		}
	}, /* @__PURE__ */ React.createElement("svg", {
		width: "720",
		height: "980",
		viewBox: "0 0 720 980",
		style: { position: "absolute" }
	}, /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("linearGradient", {
		id: "sky",
		x2: "0%",
		y2: "100%"
	}, /* @__PURE__ */ React.createElement("stop", { stopColor: "#091d32" }), /* @__PURE__ */ React.createElement("stop", {
		offset: ".59",
		stopColor: "#30576b"
	}), /* @__PURE__ */ React.createElement("stop", {
		offset: ".84",
		stopColor: "#df9b6d"
	}), /* @__PURE__ */ React.createElement("stop", {
		offset: "1",
		stopColor: "#385165"
	})), /* @__PURE__ */ React.createElement("radialGradient", { id: "glow" }, /* @__PURE__ */ React.createElement("stop", {
		stopColor: "#ffcb56",
		stopOpacity: ".6"
	}), /* @__PURE__ */ React.createElement("stop", {
		offset: "1",
		stopColor: "#ffba45",
		stopOpacity: "0"
	})), /* @__PURE__ */ React.createElement("radialGradient", { id: "silk" }, /* @__PURE__ */ React.createElement("stop", { stopColor: "#ffda71" }), /* @__PURE__ */ React.createElement("stop", {
		offset: "1",
		stopColor: "#ca291b"
	}))), /* @__PURE__ */ React.createElement("rect", {
		width: "720",
		height: "980",
		fill: "url(#sky)"
	}), /* @__PURE__ */ React.createElement("circle", {
		cx: "558",
		cy: "686",
		r: "160",
		fill: "url(#glow)"
	}), /* @__PURE__ */ React.createElement("circle", {
		cx: "558",
		cy: "686",
		r: "66",
		fill: "#ffe5ad"
	}), Array.from({ length: 85 }, (_, i) => /* @__PURE__ */ React.createElement("circle", {
		key: i,
		cx: i * 281 % 720,
		cy: i * 121 % 760,
		r: i % 3 + .5,
		fill: "#fff4db",
		opacity: ".37"
	})), /* @__PURE__ */ React.createElement("path", {
		d: "M0 694 L105 610 209 739 290 676 427 758 601 721 720 572 V980 H0",
		fill: "#395769"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M0 660 L83 740 138 708 320 810 476 752 503 775 720 640 V980 H0",
		fill: "#1e3a50"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M0 786 Q330 899 720 773 V980 H0",
		fill: "#122e42"
	}), Array.from({ length: 12 }, (_, i) => /* @__PURE__ */ React.createElement("g", {
		key: i,
		transform: `translate(${i * 65 - 15} ${805 + i * 23 % 39})`
	}, /* @__PURE__ */ React.createElement("path", {
		d: "M-30 30 V-22 H30 V30 M-49 -30 Q-17 -23 0 -59 Q17 -23 49 -30 L31 -15 H-31Z",
		fill: "#0a2334"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M-18 -12 V6 M-8 -12 V6 M12 -12 V6 M21 -12 V6",
		stroke: i % 3 ? "#f49b54" : "#f6d893",
		strokeWidth: "6"
	}))), Array.from({ length: 65 }, (_, i) => /* @__PURE__ */ React.createElement("path", {
		key: i,
		d: `M${i * 121 % 720} ${855 + i * 47 % 95} h${12 + i % 28}`,
		stroke: i % 3 ? "#5a7983" : "#fac379",
		opacity: ".6"
	})), Array.from({ length: 9 }, (_, i) => /* @__PURE__ */ React.createElement(Lantern, {
		key: i,
		x: 76 + 71 * i,
		y: 63 + 42 * Math.sin(i * Math.PI / 8),
		lit: isLit(i)
	})), [68, 652].map((x) => /* @__PURE__ */ React.createElement("g", {
		key: x,
		transform: `translate(${x} 410)`
	}, market && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Lantern, {
		x: 0,
		y: 0,
		lit: true
	}), /* @__PURE__ */ React.createElement(Lantern, {
		x: 0,
		y: 136,
		lit: true
	})), plum && /* @__PURE__ */ React.createElement("g", null, /* @__PURE__ */ React.createElement("path", {
		d: "M0 -220 Q-22 -140 6 -76 T2 100 M2 -90 L19 -135 M-5 20 L-21 -19",
		stroke: "#6b3b38",
		strokeWidth: "5",
		fill: "none"
	}), [
		-174,
		-125,
		-64,
		-10,
		45,
		91
	].map((y, i) => /* @__PURE__ */ React.createElement("g", {
		key: i,
		transform: `translate(${i % 2 ? 9 : -9} ${y})`
	}, [
		0,
		72,
		144,
		216,
		288
	].map((r) => /* @__PURE__ */ React.createElement("ellipse", {
		key: r,
		cy: "8",
		rx: "6",
		ry: "8",
		transform: `rotate(${r})`,
		fill: accent
	})), /* @__PURE__ */ React.createElement("circle", {
		r: "3",
		fill: "#f7d48e"
	})))), !plum && !market && /* @__PURE__ */ React.createElement("path", {
		d: "M-14 54 L1 -64 L19 54 L0 28Z M-13 94 L1 41 L14 94Z",
		fill: accent,
		opacity: ".68"
	}))), !street && /* @__PURE__ */ React.createElement("g", {
		transform: "translate(360 800)",
		fill: "#f8b753",
		stroke: "#fce7b0",
		strokeWidth: "2"
	}, /* @__PURE__ */ React.createElement("ellipse", {
		rx: "108",
		ry: "82",
		fill: "url(#glow)",
		stroke: "none"
	}), style.includes("鱼灯") ? /* @__PURE__ */ React.createElement("path", { d: "M-56 0 Q0 -56 45 0 L68 -20 V20 L45 0 Q0 56 -56 0Z" }) : style.includes("竹骨") ? /* @__PURE__ */ React.createElement("path", { d: "M-36 -34 H36 V34 H-36Z M-18 -34 V34 M0 -34 V34 M18 -34 V34" }) : /* @__PURE__ */ React.createElement("path", { d: "M0 25 Q-50 20 -59 -14 Q-26 -14 -20 0 Q-22 -28 0 -44 Q22 -28 20 0 Q26 -14 59 -14 Q50 20 0 25Z" }), style.includes("足印") && /* @__PURE__ */ React.createElement("g", {
		fill: "#963d2b",
		stroke: "none"
	}, /* @__PURE__ */ React.createElement("ellipse", {
		cy: "5",
		rx: "12",
		ry: "8"
	}), /* @__PURE__ */ React.createElement("circle", {
		cx: "-12",
		cy: "-5",
		r: "4"
	}), /* @__PURE__ */ React.createElement("circle", {
		cy: "-10",
		r: "5"
	}), /* @__PURE__ */ React.createElement("circle", {
		cx: "12",
		cy: "-5",
		r: "4"
	}))), /* @__PURE__ */ React.createElement("rect", {
		x: "20",
		y: "19",
		width: "680",
		height: "942",
		rx: "6",
		stroke: color,
		fill: "none"
	}), /* @__PURE__ */ React.createElement("rect", {
		x: "26",
		y: "25",
		width: "668",
		height: "930",
		rx: "4",
		stroke: accent,
		opacity: ".65",
		fill: "none"
	})), /* @__PURE__ */ React.createElement("div", { style: {
		position: "relative",
		paddingTop: 168,
		textAlign: "center",
		color
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		letterSpacing: 10,
		fontSize: 22
	} }, "仙岁长歌 · ", motif), /* @__PURE__ */ React.createElement("div", { style: {
		fontSize: 60,
		fontWeight: 700,
		letterSpacing: 6,
		margin: "12px auto 26px"
	} }, street ? "万家灯谱" : "丁未万家灯火"), /* @__PURE__ */ React.createElement("div", { style: {
		margin: "auto",
		width: 530,
		padding: "16px 30px",
		background: "#0b2537bd",
		border: "1px solid #cba16e",
		borderRadius: 8
	} }, details)), /* @__PURE__ */ React.createElement("div", { style: {
		position: "absolute",
		bottom: 54,
		width: "100%",
		color: "#ffe5b5",
		textAlign: "center",
		fontSize: 21,
		letterSpacing: 3
	} }, "岁岁常欢愉 · 年年皆胜意"))));
}

//#endregion
export { SpringScroll as default };