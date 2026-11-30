import { Box, Text } from 'ink';
import { Colors, HAlign, Icons, VAlign } from '../../styles.js';
import { PromptPanel } from '../../components/PromptPanel.js';
import { track, isTelemetryEnabled } from '@spotify-confidence/core';
import { hasIncompatibleFramework } from '../../lib/goals.js';
import { findSdk } from '../../lib/sdk-options.js';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useNavigation } from '../../hooks/useNavigation.js';
import { useProjectDetection } from './useProjectDetection.js';
import { useIsNarrow } from '../../hooks/useIsNarrow.js';
import { useIsShort } from '../../hooks/useIsShort.js';
import { useSession } from '../../store.js';
import { welcomeMenuSelect } from './log-messages.js';
import { welcomeMenuSelected } from './telemetry-events.js';
import { MENU_OPTIONS, MENU_OPTIONS_NO_START, type MenuAction } from './actions.js';
import { tagline, intro, steps } from './content.js';
import { ScreenId } from '../../lib/session.js';

export function WelcomeScreen() {
  const session = useSession();
  const wizardTagline = tagline(session);
  const wizardIntro = intro(session);
  const wizardSteps = steps(session);
  const navigate = useNavigation(ScreenId.Welcome);
  const log = useLogger(ScreenId.Welcome);
  const quit = useQuit();
  const detectionAttempted = useProjectDetection();
  const dir = session.projectDir;

  const frameworkId = session.framework;
  const frameworkSource = session.frameworkSource;
  const frameworkLabel = frameworkId ? (findSdk(frameworkId)?.label ?? frameworkId) : null;

  const narrow = useIsNarrow();
  const short = useIsShort();
  const align = narrow ? HAlign.Left : HAlign.Center;

  const telemetryOn = isTelemetryEnabled();
  const incompatible = hasIncompatibleFramework(session.onboardingGoals, session.framework);
  const frameworkIcon = incompatible ? Icons.diamond : frameworkLabel ? Icons.check : Icons.cross;
  const frameworkColor = incompatible
    ? Colors.warning
    : frameworkLabel
      ? Colors.success
      : Colors.warning;

  const frameworkUnknown = detectionAttempted && frameworkLabel === null;
  const menuOptions = frameworkUnknown || incompatible ? MENU_OPTIONS_NO_START : MENU_OPTIONS;

  function handleMenuSelect(value: MenuAction) {
    log(
      welcomeMenuSelect({
        label: menuOptions.find((o) => o.value === value)?.label ?? value,
        dir,
        framework: frameworkLabel,
        source: frameworkSource,
      }),
    );

    track(welcomeMenuSelected(value));

    if (value === 'start') navigate.to('start');
    else if (value === 'framework') navigate.to('framework');
    else if (value === 'about') navigate.to('about');
    else if (value === 'quit') quit(0);
  }

  return (
    <Box flexDirection="column" flexGrow={1} justifyContent="space-between">
      <Box flexDirection="column" alignItems={align} flexGrow={1} justifyContent={VAlign.Center}>
        <Box>
          <Text color={Colors.primary} bold>
            Confidence Quickstart
          </Text>
        </Box>

        <Box marginBottom={1} flexDirection="column" alignItems={align}>
          <Text>{wizardTagline}</Text>
          <Text color={incompatible ? Colors.warning : undefined}>{wizardIntro}</Text>
        </Box>

        {!short && (
          <Box marginBottom={2} flexDirection="column">
            {wizardSteps.map((step, i) => (
              <Text key={step}>{`${i + 1}. ${step}`}</Text>
            ))}
          </Box>
        )}

        <Box flexDirection="column">
          <Text>
            <Text color={Colors.muted}>{'Directory  '}</Text>
            <Text color={Colors.success}>{Icons.check}</Text>
            <Text> {dir}</Text>
          </Text>
          <Text>
            <Text color={Colors.muted}>{'Framework  '}</Text>
            {detectionAttempted ? (
              <>
                <Text color={frameworkColor}>{frameworkIcon}</Text>
                <Text> {frameworkLabel ?? 'Could not auto-detect'}</Text>
                {frameworkSource && <Text color={Colors.muted}> ({frameworkSource})</Text>}
              </>
            ) : (
              <Text color={Colors.muted}>detecting...</Text>
            )}
          </Text>
          <Text>
            <Text color={Colors.muted}>{'Telemetry  '}</Text>
            {telemetryOn ? (
              <>
                <Text color={Colors.success}>{Icons.check}</Text>
                <Text color={Colors.muted}>
                  {' on · to opt out, use CONFIDENCE_TELEMETRY=false'}
                </Text>
              </>
            ) : (
              <>
                <Text color={Colors.muted}>{Icons.cross}</Text>
                <Text color={Colors.muted}>{' off'}</Text>
              </>
            )}
          </Text>
        </Box>
      </Box>

      {detectionAttempted ? (
        <PromptPanel
          mode="select"
          status={frameworkUnknown ? 'Select your framework' : 'Ready to get started?'}
          options={menuOptions}
          onSelect={handleMenuSelect}
        />
      ) : (
        <PromptPanel mode="info" status="Detecting your project..." />
      )}
    </Box>
  );
}
