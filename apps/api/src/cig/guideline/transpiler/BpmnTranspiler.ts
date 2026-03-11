import { layoutProcess } from 'bpmn-auto-layout';

import {
	ConditionGroup,
	constraintToLabel,
	DecisionEdgeData,
	EdgeConstraint,
	RecommendationNodeData,
	WorkflowData
} from '@repo/shared-types';
import {
	conditionGroupToFeel,
	generateForwardAdjacencyList,
	generateReverseAdjacencyList
} from './utils';
import { gatherForm, choiceForm } from './form.template';
import {
	edge as edgeTemplate,
	choiceNode,
	decisionNode,
	incomingFlow,
	outgoingFlow,
	pauseNode,
	recommendationNode,
	decisionEdge,
	mainBpmn,
	stopNode
} from './bpmn.template';
import JSZip from 'jszip';

interface BpmnFiles {
	bpmn: string;
	forms: { id: string; [key: string]: any }[];
}

class BpmnTranspiler {
	private guidelineId: string;
	private guidelineName: string;
	private workflow: WorkflowData;

	private choiceNodes: string[];
	private xmls: string[];
	private forms: { id: string; [key: string]: any }[];
	private children: Record<string, string[]>;
	private parents: Record<string, string[]>;

	constructor(guidelineName: string, guidelineId: string, workflow: WorkflowData) {
		this.guidelineId = guidelineId;
		this.guidelineName = guidelineName;
		this.workflow = workflow;

		this.xmls = [];
		this.forms = [];

		this.children = generateForwardAdjacencyList(workflow);
		this.parents = generateReverseAdjacencyList(workflow);
		this.choiceNodes = workflow.nodes
			.filter((node) => node.type === 'choice')
			.map((node) => node.id);

		this.forms.push(gatherForm(guidelineId));
	}

	public async transpile(): Promise<BpmnFiles> {
		this.generateNodes();
		this.generateEdges();
		const firstChild = this.workflow.edges.find((edge) => edge.source === '1')?.target;

		if (!firstChild) {
			throw new Error('Workflow must have a start node with an outgoing edge');
		}

		const main = mainBpmn(this.guidelineId, this.guidelineName, this.xmls.join('\n'), firstChild);
		const collapsed = await layoutProcess(main);
		const replaced = collapsed.replace(
			/(<bpmndi:BPMNShape\s[^>]*bpmnElement="Activity_subprocess_main"[^>]*)(>)/,
			'$1 isExpanded="true"$2'
		);

		return { bpmn: await layoutProcess(replaced), forms: this.forms };
	}

	public static filesToZip(name: string, files: BpmnFiles) {
		const zip = new JSZip();

		zip.file(`${name}.bpmn`, files.bpmn);
		files.forms.forEach((form) => {
			zip.file(`${form.id}.form`, JSON.stringify(form, null, 2));
		});

		return zip.generateNodeStream({ type: 'nodebuffer', streamFiles: true });
	}

	private generateNodes(): void {
		for (const node of this.workflow.nodes) {
			switch (node.type) {
				case 'recommendation':
					const data = node.data as unknown as RecommendationNodeData;
					this.generateRecommendationNode(node.id, data.displayName, data.actionType || 'Perform');
					break;
				case 'pause':
					this.generatePauseNode(node.id);
					break;
				case 'choice':
					this.generateChoiceNode(node.id);
					break;
				case 'decision':
					this.generateDecisionNode(node.id);
					break;
				case 'start':
					break;
				case 'stop':
					this.generateStopNode(node.id);
					break;
				default:
					throw new Error(`Unsupported node type: ${node.type}`);
			}
		}
	}

	private generateRecommendationNode(id: string, displayName: string, action: string): void {
		this.xmls.push(
			recommendationNode(
				id,
				`${action} ${displayName}`,
				this._generateIncomingFlows(id),
				this._generateOutgoingFlows(id)
			)
		);
	}

	private generatePauseNode(id: string): void {
		this.xmls.push(pauseNode(id, this._generateIncomingFlows(id), this._generateOutgoingFlows(id)));
	}

	private generateStopNode(id: string): void {
		this.xmls.push(stopNode(id, this._generateIncomingFlows(id)));
	}

	private generateChoiceNode(id: string): void {
		const choices = this.children[id].map((childId) => {
			const node = this.workflow.nodes.find((node) => node.id === childId);
			const data = node?.data as unknown as RecommendationNodeData;
			return {
				value: childId,
				label: `${data.actionType} ${data.displayName}`
			};
		});

		this.forms.push(choiceForm(this.guidelineId, id, choices));
		this.xmls.push(
			choiceNode(
				this.guidelineId,
				id,
				this._generateIncomingFlows(id),
				this._generateOutgoingFlows(id)
			)
		);
	}

	private generateDecisionNode(id: string): void {
		const defaultNode =
			this.workflow.edges.find((edge) => {
				if (edge.source === id) {
					const constraint = edge.data as unknown as DecisionEdgeData;
					return constraint?.constraint?.isDefault;
				}
				return false;
			})?.target || null;
		const parsedDefaultNode = defaultNode ? this._parseOutgoingId(defaultNode) : null;

		this.xmls.push(
			decisionNode(
				id,
				parsedDefaultNode,
				this._generateIncomingFlows(id),
				this._generateOutgoingFlows(id)
			)
		);
	}

	private generateEdges(): void {
		for (const edge of this.workflow.edges) {
			const constraint = edge.data as unknown as DecisionEdgeData;
			if (constraint?.constraint && constraint.constraint.conditionGroup) {
				this.generateDecisionEdge(edge.source, edge.target, constraint.constraint.conditionGroup);
			} else if (this.choiceNodes.includes(edge.source)) {
				this.generateChoiceEdge(edge.source, edge.target);
			} else {
				this.xmls.push(edgeTemplate(edge.source, this._parseOutgoingId(edge.target)));
			}
		}
	}

	private generateDecisionEdge(
		sourceId: string,
		targetId: string,
		conditionGroup: ConditionGroup
	): void {
		const wrapper: EdgeConstraint = { isDefault: false, conditionGroup };
		const condition = conditionGroupToFeel(conditionGroup);
		const label = constraintToLabel(wrapper);
		this.xmls.push(decisionEdge(sourceId, this._parseOutgoingId(targetId), condition, label));
	}

	private generateChoiceEdge(sourceId: string, targetId: string) {
		const condition = `choice_${sourceId} = "${targetId}"`;
		this.xmls.push(decisionEdge(sourceId, targetId, condition));
	}

	private _parseOutgoingId(id: string): string {
		if (this.choiceNodes.includes(id)) {
			return `${id}_in`;
		}
		return id;
	}

	private _generateIncomingFlows(id: string): string {
		const incomingFlows = this.parents[id];

		if (!incomingFlows) {
			return '';
		}

		return incomingFlows
			.map((parentId) => {
				return incomingFlow(parentId, this._parseOutgoingId(id));
			})
			.join('\n');
	}

	private _generateOutgoingFlows(id: string): string {
		const outgoingFlows = this.children[id];

		if (!outgoingFlows) {
			return '';
		}

		return outgoingFlows
			.map((childId) => {
				const parsedId = this._parseOutgoingId(childId);
				return outgoingFlow(id, parsedId);
			})
			.join('\n');
	}
}

export default BpmnTranspiler;
