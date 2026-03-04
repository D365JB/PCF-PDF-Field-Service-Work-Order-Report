import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { ExportPdfControlView } from "./control/ExportPdfControl";

export class ExportPdfControl implements ComponentFramework.StandardControl<IInputs, IOutputs> {
    private view: ExportPdfControlView;

    constructor() {
        this.view = new ExportPdfControlView();
    }

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void,
        state: ComponentFramework.Dictionary,
        container: HTMLDivElement
    ): void {
        this.view.init(context, notifyOutputChanged, state, container);
    }

    public updateView(context: ComponentFramework.Context<IInputs>): void {
        this.view.updateView(context);
    }

    public getOutputs(): IOutputs {
        return this.view.getOutputs();
    }

    public destroy(): void {
        this.view.destroy();
    }
}