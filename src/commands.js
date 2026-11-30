const { getFileName } = require("./get-file-name");
const { getFolderName } = require("./get-folder-name");

function takeScreenshot(args) {
    const deleteFolder = Cypress.spec.name.split("/", 1)[0];
    let from = Cypress.spec.name;

    if (Cypress.browser.isHeaded) {
        from = "";
    }

    const { subject, fileName, screenshotOptions } = args;
    const objToOperateOn = subject ? cy.get(subject) : cy;
    objToOperateOn.screenshot(fileName, screenshotOptions).task(
        "visualRegressionCopy",
        {
            from,
            folderName: args.fileName,
            fileName: args.fileName,
            deleteFolder,
            type: args.type,
            testPath: Cypress.spec.absolute,
            isHeadless: Cypress.browser.isHeadless,
            absolute: Cypress.spec.absolute,
            specType: Cypress.spec.specType,
            relativePath: Cypress.spec.relativeToCommonRoot ?? "",
        },
        { log: false },
    );
}

/**
 * @typedef {object} PluginTaskOptions
 * @property {string} filename
 * @property {string} specDirectory
 * @property {"actual"|"base"} type
 * @property {number} errorThreshold
 * @property {string} testPath
 */

/**
 * @param {PluginTaskOptions} options
 * @param {number} remainingAttempts
 */
function takeScreenshotsUntilMatch(args, options, remainingAttempts) {
    takeScreenshot(args);

    cy.task("toMatchScreenshotsPlugin", options, {
        log: false,
    }).then((result) => {
        if (!result.error) {
            return;
        }

        const attemptsLeft = remainingAttempts - 1;
        if (attemptsLeft === 0) {
            if (args.type === "base") {
                return;
            }
            throw new Error(result.error);
        }
        cy.log("Retrying after 200ms");
        cy.wait(200); // eslint-disable-line sonarjs/no-fixed-wait-in-tests -- technical debt
        takeScreenshotsUntilMatch(args, options, attemptsLeft);
    });
}

function toMatchScreenshot(subject, screenshotOptions) {
    Cypress.log({
        name: "visual-regression",
        message: ["Matching screenshot"],
        $el: subject,
    });

    let defaultThreshold;
    let defaultRetries;

    cy.task("visualRegressionDefaults", {
        log: false,
    }).then((defaults) => {
        defaultThreshold = defaults.threshold;
        defaultRetries = defaults.retries;
    });

    cy.env(["type"], { log: false }).then(({ type }) => {
        type = type === "base" ? "base" : "actual";

        let errorThreshold = defaultThreshold;
        let retries = defaultRetries;
        let baseDelay;

        if (typeof screenshotOptions === "number") {
            errorThreshold = screenshotOptions;
        } else if (typeof screenshotOptions === "object") {
            baseDelay = screenshotOptions.baseDelay || undefined;
            retries = screenshotOptions.retries || defaultRetries;
            errorThreshold =
                screenshotOptions.errorThreshold || defaultThreshold;
        }

        const fileName = getFileName(Cypress.currentTest, Cypress.spec);
        const folderName = getFolderName(Cypress.spec);
        const args = {
            type,
            screenshotOptions,
            subject,
            folderName,
            fileName,
        };

        const options = {
            fileName,
            specDirectory: folderName,
            type,
            errorThreshold,
            relative: Cypress.spec.relative,
            testingType: Cypress.testingType,
            testPath: Cypress.spec.absolute,
        };

        if (baseDelay) {
            cy.wait(baseDelay);
        }
        takeScreenshotsUntilMatch(args, options, retries);
    });
}

Cypress.Commands.add(
    "toMatchScreenshot",
    { prevSubject: "optional" },
    toMatchScreenshot,
);
