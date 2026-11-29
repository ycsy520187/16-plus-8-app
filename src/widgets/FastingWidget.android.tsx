import { Button, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  paddingAll,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import { DEFAULT_WIDGET_PROPS, type FastingWidgetProps } from './types';

const FastingWidgetComponent = (props: FastingWidgetProps) => {
  'widget';
  const timeTitle =
    props.phase === 'eating' || props.phase === 'no_plan'
      ? props.eatLeftLabel
      : props.toStartLabel;

  const daysText =
    props.remainingDays >= 0
      ? `${props.remainingDays}${props.daysUnit}`
      : props.noPlanLabel;

  const timeText =
    props.phase === 'no_plan' ? props.noPlanLabel : props.timeDisplayText;

  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background('#09090B'),
        cornerRadius(16),
        paddingAll(12),
      ]}
    >
      <Row modifiers={[fillMaxWidth()]}>
        <Text color="#FFFFFF" style={{ fontSize: 13, fontWeight: 'bold' }}>
          16+8
        </Text>
        <Spacer modifiers={[width(8)]} />
        <Text color="#A1A1AA" style={{ fontSize: 11 }}>
          {props.windowText}
        </Text>
      </Row>

      <Row modifiers={[fillMaxWidth(), paddingAll(4)]}>
        {/* 剩余进食时间 */}
        <Column
          modifiers={[
            background('#18181B'),
            cornerRadius(10),
            paddingAll(8),
          ]}
        >
          <Text color="#A1A1AA" style={{ fontSize: 10 }}>
            {timeTitle}
          </Text>
          <Text
            color={props.phase === 'eating' ? '#FFFFFF' : '#4ADE80'}
            style={{ fontSize: 15, fontWeight: 'bold' }}
          >
            {timeText}
          </Text>
        </Column>

        <Spacer modifiers={[width(6)]} />

        {/* 剩余天数 */}
        <Column
          modifiers={[
            background('#18181B'),
            cornerRadius(10),
            paddingAll(8),
          ]}
        >
          <Text color="#A1A1AA" style={{ fontSize: 10 }}>
            {props.daysLeftLabel}
          </Text>
          <Text color="#FFFFFF" style={{ fontSize: 15, fontWeight: 'bold' }}>
            {daysText}
          </Text>
        </Column>

        <Spacer modifiers={[width(6)]} />

        {/* 喝水 +1 */}
        <Column
          modifiers={[
            background('#18181B'),
            cornerRadius(10),
            paddingAll(8),
          ]}
        >
          <Text color="#38BDF8" style={{ fontSize: 10 }}>
            💧 {props.waterLabel} {props.waterCups}/{props.waterGoal}
          </Text>
          <Button
            colors={{ containerColor: '#0284C7', contentColor: '#FFFFFF' }}
            onClick={
              (() => ({
                ...props,
                waterCups: props.waterCups + 1,
              })) as unknown as () => void
            }
          >
            <Text color="#FFFFFF" style={{ fontSize: 12, fontWeight: 'bold' }}>
              +1
            </Text>
          </Button>
        </Column>
      </Row>
    </Column>
  );
};

const FastingWidget = createWidget<FastingWidgetProps>(
  'FastingWidget',
  FastingWidgetComponent,
  DEFAULT_WIDGET_PROPS
);

export default FastingWidget;
