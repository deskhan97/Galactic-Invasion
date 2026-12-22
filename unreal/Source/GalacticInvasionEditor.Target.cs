using UnrealBuildTool;

public class GalacticInvasionEditorTarget : TargetRules
{
	public GalacticInvasionEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("GalacticInvasion");
	}
}
