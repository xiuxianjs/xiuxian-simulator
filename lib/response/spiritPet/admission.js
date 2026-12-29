import { useMessage } from "../../utils/useMessage.js";
import { number, record, text } from "../../api/schemas/ranking-values.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { spiritPetBloodlineName } from "./statPresentation.js";
import { petLifeText } from "./petLife.js";
import { firstPetGuidance, ownedPetList, petAvailability } from "./guidance.js";
import { bloodlineArguments, bloodlineList } from "./bloodlineFilter.js";

//#region src/response/spiritPet/admission.ts
function spiritPetAdmissionCommand(mode, petId = 0) {
	return `/灵宠山 ${mode}${petId ? ` 灵宠 ${petId}` : ""}`;
}
function spiritPetAdmissionLink(petId) {
	return {
		label: "查看待加入灵宠",
		command: spiritPetAdmissionCommand("新增", petId)
	};
}
async function showPendingSpiritPets(event, next, mode, page, focusPetId = 0, grade = "", menu = false) {
	const [message] = useMessage();
	const result = await runRobotBusiness(event, "spirit-pet.storage", {
		page,
		pageOnly: true,
		...bloodlineArguments(grade),
		...focusPetId ? { focusPetId } : {}
	}, record, next);
	if (result.handled) return;
	const data = result.data;
	const canJoin = data.hasVacancy === true;
	const items = Array.isArray(data.pets) ? data.pets.map((value) => {
		const pet = record(value);
		const id = number(pet.id);
		const canMove = pet.canMove === true;
		return {
			title: text(pet.displayName),
			id,
			suffix: typeof pet.bloodline === "number" ? `〔${spiritPetBloodlineName(pet.bloodline)}〕` : void 0,
			lines: [
				`境界：${text(pet.realmName)}`,
				`剩余寿命：${petLifeText(number(pet.remainingSeconds))}`,
				id === focusPetId ? "状态：本次查看的灵宠" : "",
				...!canMove ? ["状态：暂不可加入，可在灵宠详情查看状态"] : []
			].filter(Boolean),
			actions: canMove ? [canJoin ? {
				label: "加入灵宠山",
				command: `/灵宠迁移 ${id} 入住`
			} : {
				label: "选这只入山",
				command: `/灵宠山替换 ${id}`
			}] : [{
				label: "查看灵宠",
				command: `/灵宠详情 ${id} 待加入 ${mode}${grade ? ` ${grade}` : ""} ${number(data.page)}`
			}]
		};
	}) : [];
	const availability = petAvailability(data.availability);
	const empty = grade ? { lines: [`暂无待加入的${grade}血脉灵宠`] } : availability && !availability.entered && !availability.listed && !availability.pending ? firstPetGuidance() : {
		lines: ["状态：暂无可加入的灵宠"],
		actions: [ownedPetList]
	};
	await message.send(bloodlineList({
		isPrivate: event.isPrivate ?? false,
		bar: false,
		bid: event.UserId,
		title: mode === "替换" ? "替换饲养位 · 待加入灵宠" : "加入灵宠山 · 待加入灵宠",
		sections: [
			{ lines: [
				`灵宠山：${number(data.occupied)}/${number(data.capacity)} 个饲养位`,
				...!canJoin && items.length ? ["状态：饲养位已满，选定要加入的灵宠后再选择移出对象"] : [],
				...data.focusMissing === true ? ["状态：这只灵宠已不在待加入列表，可重新选择"] : []
			] },
			...items,
			...items.length ? [] : [empty]
		],
		nav: {
			current: number(data.page),
			total: number(data.pages),
			count: number(data.total),
			command: `${spiritPetAdmissionCommand(mode, focusPetId)}${grade ? ` ${grade}` : ""} {page}`
		},
		footer: [{
			label: "返回灵宠山",
			command: "/灵宠山"
		}]
	}, {
		base: spiritPetAdmissionCommand(mode),
		grade,
		page: number(data.page),
		menu
	}));
}

//#endregion
export { showPendingSpiritPets, spiritPetAdmissionCommand, spiritPetAdmissionLink };