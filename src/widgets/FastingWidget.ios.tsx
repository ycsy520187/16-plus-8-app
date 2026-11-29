import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  monospacedDigit,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { DEFAULT_WIDGET_PROPS, type FastingWidgetProps } from './types';

const FastingWidgetComponent = (
  props: FastingWidgetProps,
  environment: WidgetEnvironment
) => {
  'widget';
  const isSmall = environment.widgetFamily === 'systemSmall';
  const hasTimer =
    props.phase !== 'no_plan' && props.targetTimestampMs > props.startTimestampMs;
  const timeTitle =
    props.phase === 'eating'
      ? props.eatLeftLabel
      : props.phase === 'no_plan'
        ? props.eatLeftLabel
        : props.toStartLabel;

  const daysText =
    props.remainingDays >= 0
      ? `${props.remainingDays}${props.daysUnit}`
      : props.noPlanLabel;

  if (isSmall) {
    return (
      <VStack
        alignment="leading"
        spacing={6}
        modifiers={[
          padding({ all: 12 }),
          containerBackground('#09090B', 'widget'),
        ]}
      >
        <HStack>
          <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>
            16+8
          </Text>
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle('#A1A1AA')]}>
            {daysText}
          </Text>
        </HStack>

        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 10 }), foregroundStyle('#A1A1AA')]}>
            {timeTitle}
          </Text>
          {hasTimer ? (
            <Text
              timerInterval={{
                lower: new Date(props.startTimestampMs),
                upper: new Date(props.targetTimestampMs),
              }}
              countsDown
              modifiers={[
                font({ size: 22, weight: 'bold' }),
                foregroundStyle(props.phase === 'eating' ? '#FFFFFF' : '#4ADE80'),
                monospacedDigit(),
              ]}
            />
          ) : (
            <Text modifiers={[font({ size: 18, weight: 'bold' }), foregroundStyle('#71717A')]}>
              {props.noPlanLabel}
            </Text>
          )}
        </VStack>

        <Spacer />

        <Button
          label={`💧 ${props.waterCups}/${props.waterGoal} +1`}
          target="add_water"
          onPress={
            (() => ({
              ...props,
              waterCups: props.waterCups + 1,
            })) as unknown as () => void
          }
          modifiers={[buttonStyle('borderedProminent'), tint('#0284C7')]}
        />
      </VStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={10}
      modifiers={[
        padding({ all: 14 }),
        containerBackground('#09090B', 'widget'),
      ]}
    >
      <HStack>
        <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>
          16+8
        </Text>
        <Spacer />
        <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle('#A1A1AA')]}>
          {props.windowText}
        </Text>
      </HStack>

      <HStack spacing={8}>
        {/* 剩余进食时间 */}
        <VStack
          alignment="leading"
          spacing={4}
          modifiers={[
            padding({ all: 10 }),
            background('#18181B'),
            cornerRadius(12),
          ]}
        >
          <Text modifiers={[font({ size: 11 }), foregroundStyle('#A1A1AA')]}>
            {timeTitle}
          </Text>
          {hasTimer ? (
            <Text
              timerInterval={{
                lower: new Date(props.startTimestampMs),
                upper: new Date(props.targetTimestampMs),
              }}
              countsDown
              modifiers={[
                font({ size: 18, weight: 'bold' }),
                foregroundStyle(props.phase === 'eating' ? '#FFFFFF' : '#4ADE80'),
                monospacedDigit(),
              ]}
            />
          ) : (
            <Text modifiers={[font({ size: 16, weight: 'bold' }), foregroundStyle('#71717A')]}>
              {props.noPlanLabel}
            </Text>
          )}
        </VStack>

        {/* 剩余天数 */}
        <VStack
          alignment="leading"
          spacing={4}
          modifiers={[
            padding({ all: 10 }),
            background('#18181B'),
            cornerRadius(12),
          ]}
        >
          <Text modifiers={[font({ size: 11 }), foregroundStyle('#A1A1AA')]}>
            {props.daysLeftLabel}
          </Text>
          <Text modifiers={[font({ size: 18, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>
            {daysText}
          </Text>
        </VStack>

        {/* 喝水 +1 按钮 */}
        <VStack
          alignment="leading"
          spacing={4}
          modifiers={[
            padding({ all: 10 }),
            background('#18181B'),
            cornerRadius(12),
          ]}
        >
          <Text modifiers={[font({ size: 11 }), foregroundStyle('#38BDF8')]}>
            💧 {props.waterLabel}
          </Text>
          <Button
            label={`${props.waterCups}/${props.waterGoal} +1`}
            target="add_water"
            onPress={
              (() => ({
                ...props,
                waterCups: props.waterCups + 1,
              })) as unknown as () => void
            }
            modifiers={[buttonStyle('borderedProminent'), tint('#0284C7')]}
          />
        </VStack>
      </HStack>
    </VStack>
  );
};

const FastingWidget = createWidget<FastingWidgetProps>(
  'FastingWidget',
  FastingWidgetComponent,
  DEFAULT_WIDGET_PROPS
);

export default FastingWidget;
