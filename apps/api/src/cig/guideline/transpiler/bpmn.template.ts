export const mainBpmn = (
	id: string,
	name: string,
	children: string,
	firstChildId: string
): string => {
	return `
<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:modeler="http://camunda.org/schema/modeler/1.0" id="Definitions_0le0kia" targetNamespace="http://bpmn.io/schema/bpmn" exporter="Camunda Modeler" exporterVersion="5.37.0" modeler:executionPlatform="Camunda Cloud" modeler:executionPlatformVersion="8.7.0">
  <bpmn:process id="guideline_${id}" name="${name}" isExecutable="true">
    <bpmn:startEvent id="StartEvent_1">
      <bpmn:extensionElements>
        <zeebe:properties>
          <zeebe:property name="camundaModeler:exampleOutputJson" value="" />
        </zeebe:properties>
      </bpmn:extensionElements>
      <bpmn:outgoing>Flow_start_gather</bpmn:outgoing>
    </bpmn:startEvent>
    <bpmn:userTask id="Activity_gather" name="Gather information">
      <bpmn:extensionElements>
        <zeebe:userTask />
        <zeebe:formDefinition formId="guideline_${id}_gather" />
      </bpmn:extensionElements>
      <bpmn:incoming>Flow_start_gather</bpmn:incoming>
      <bpmn:outgoing>Flow_gather_main</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:subProcess id="Activity_interrupt" name="End patient flow" triggeredByEvent="true">
      <bpmn:sequenceFlow id="Flow_escl_start_end" sourceRef="Event_escl_start" targetRef="Event_escl_end" />
      <bpmn:startEvent id="Event_escl_start">
        <bpmn:outgoing>Flow_escl_start_end</bpmn:outgoing>
        <bpmn:escalationEventDefinition id="EscalationEventDefinition_end" escalationRef="Escalation_guideline_${id}_end" />
      </bpmn:startEvent>
      <bpmn:endEvent id="Event_escl_end">
        <bpmn:incoming>Flow_escl_start_end</bpmn:incoming>
        <bpmn:terminateEventDefinition id="TerminateEventDefinition_end" />
      </bpmn:endEvent>
    </bpmn:subProcess>
    <bpmn:subProcess id="Activity_subprocess_main" name="Guideline logic">
      <bpmn:incoming>Flow_gather_main</bpmn:incoming>
      <bpmn:outgoing>Flow_main_end</bpmn:outgoing>
      <bpmn:startEvent id="Node_1">
        <bpmn:outgoing>Flow_1_${firstChildId}</bpmn:outgoing>
      </bpmn:startEvent>
      ${children}
    </bpmn:subProcess>
    <bpmn:sequenceFlow id="Flow_start_gather" sourceRef="StartEvent_1" targetRef="Activity_gather" />
    <bpmn:sequenceFlow id="Flow_gather_main" sourceRef="Activity_gather" targetRef="Activity_subprocess_main" />
    <bpmn:endEvent id="Event_end">
      <bpmn:incoming>Flow_main_end</bpmn:incoming>
    </bpmn:endEvent>
    <bpmn:sequenceFlow id="Flow_main_end" sourceRef="Activity_subprocess_main" targetRef="Event_end" />
    <bpmn:boundaryEvent id="Event_receive_interrupt" attachedToRef="Activity_subprocess_main">
      <bpmn:outgoing>Flow_interrupt_escl</bpmn:outgoing>
      <bpmn:messageEventDefinition id="MessageEventDefinition_end" messageRef="Message_end" />
    </bpmn:boundaryEvent>
    <bpmn:sequenceFlow id="Flow_interrupt_escl" sourceRef="Event_receive_interrupt" targetRef="Event_trigger_escl" />
    <bpmn:endEvent id="Event_trigger_escl">
      <bpmn:incoming>Flow_interrupt_escl</bpmn:incoming>
      <bpmn:escalationEventDefinition id="EscalationEventDefinition_trigger" escalationRef="Escalation_guideline_${id}_end" />
    </bpmn:endEvent>
    <bpmn:boundaryEvent id="Event_receive_interrupt_gather" attachedToRef="Activity_gather">
      <bpmn:outgoing>Flow_interrupt_escl_gather</bpmn:outgoing>
      <bpmn:messageEventDefinition id="MessageEventDefinition_end_gather" messageRef="Message_end" />
    </bpmn:boundaryEvent>
    <bpmn:sequenceFlow id="Flow_interrupt_escl_gather" sourceRef="Event_receive_interrupt_gather" targetRef="Event_trigger_escl_gather" />
    <bpmn:endEvent id="Event_trigger_escl_gather">
      <bpmn:incoming>Flow_interrupt_escl_gather</bpmn:incoming>
      <bpmn:escalationEventDefinition id="EscalationEventDefinition_trigger_gather" escalationRef="Escalation_guideline_${id}_end" />
    </bpmn:endEvent>
  </bpmn:process>
  <bpmn:message id="Message_end" name="end_guideline_${id}">
    <bpmn:extensionElements>
      <zeebe:subscription correlationKey="=patientId" />
    </bpmn:extensionElements>
  </bpmn:message>
  <bpmn:message id="Message_uncontrolled" name="uncontrolled_guideline_${id}">
    <bpmn:extensionElements>
      <zeebe:subscription correlationKey="=patientId" />
    </bpmn:extensionElements>
  </bpmn:message>
  <bpmn:escalation id="Escalation_guideline_${id}_end" name="stop" escalationCode="STOP" />
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="guideline_${id}"></bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
};

export const incomingFlow = (sourceId: string, targetId: string) => {
	return `
      <bpmn:incoming>Flow_${sourceId}_${targetId}</bpmn:incoming>
`;
};

export const outgoingFlow = (sourceId: string, targetId: string) => {
	return `
      <bpmn:outgoing>Flow_${sourceId}_${targetId}</bpmn:outgoing>
`;
};

export const edge = (sourceId: string, targetId: string): string => {
	return `
      <bpmn:sequenceFlow id="Flow_${sourceId}_${targetId}" sourceRef="Node_${sourceId}" targetRef="Node_${targetId}" />
`;
};

export const recommendationNode = (
	id: string,
	displayName: string,
	incomingBpmn: string,
	outgoingBpmn: string
): string => {
	return `
      <bpmn:userTask id="Node_${id}" name="${displayName}">
        <bpmn:extensionElements>
          <zeebe:userTask />
        </bpmn:extensionElements>
        ${incomingBpmn}
		${outgoingBpmn}
      </bpmn:userTask>
`;
};

export const pauseNode = (id: string, incomingBpmn: string, outgoingBpmn: string): string => {
	return `
      <bpmn:intermediateCatchEvent id="Node_${id}">
        <bpmn:messageEventDefinition id="Event_${id}" messageRef="Message_uncontrolled" />
        ${incomingBpmn}
		${outgoingBpmn}
      </bpmn:intermediateCatchEvent>
`;
};

export const choiceNode = (
	guidelineId: string,
	id: string,
	incomingBpmn: string,
	outgoingBpmn: string
): string => {
	return `
      <bpmn:userTask id="Node_${id}_in" name="Treatment choice">
        <bpmn:extensionElements>
          <zeebe:formDefinition formId="guideline_${guidelineId}_choice_${id}_form" />
          <zeebe:userTask />
        </bpmn:extensionElements>
        ${incomingBpmn}
        <bpmn:outgoing>Flow_choice_${id}</bpmn:outgoing>
      </bpmn:userTask>
      <bpmn:exclusiveGateway id="Node_${id}">
        <bpmn:incoming>Flow_choice_${id}</bpmn:incoming>
        ${outgoingBpmn}
      </bpmn:exclusiveGateway>
      <bpmn:sequenceFlow id="Flow_choice_${id}" sourceRef="Node_${id}_in" targetRef="Node_${id}" />
`;
};

export const stopNode = (id: string, incomingBpmn: string): string => {
	return `
      <bpmn:endEvent id="Node_${id}">
        ${incomingBpmn}
      </bpmn:endEvent>
`;
};

export const decisionNode = (
	id: string,
	defaultNode: string | null,
	incomingBpmn: string,
	outgoingBpmn: string
): string => {
	const defaultText = defaultNode ? `default="Flow_${id}_${defaultNode}"` : '';
	return `
      <bpmn:exclusiveGateway id="Node_${id}" ${defaultNode ? defaultText : ''}>
        ${incomingBpmn}
        ${outgoingBpmn}
      </bpmn:exclusiveGateway>
`;
};

export const decisionEdge = (
	sourceId: string,
	targetId: string,
	cond: string,
	label?: string
): string => {
	const labelText = label ? `name="${label}"` : '';
	return `
      <bpmn:sequenceFlow id="Flow_${sourceId}_${targetId}" ${labelText} sourceRef="Node_${sourceId}" targetRef="Node_${targetId}">
        <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">=${cond}</bpmn:conditionExpression>
      </bpmn:sequenceFlow>
`;
};
